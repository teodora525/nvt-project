package com.only_kicks.project.service;

import com.only_kicks.project.dto.CursorPageDto;
import com.only_kicks.project.dto.UserDto;
import com.only_kicks.project.model.Role;
import jakarta.persistence.EntityManager;
import jakarta.persistence.Query;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

@Service
@RequiredArgsConstructor
public class UserService {

    private static final java.util.regex.Pattern FULL_EMAIL_PATTERN =
            java.util.regex.Pattern.compile("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$");

    private final EntityManager entityManager;

    @Transactional(readOnly = true)
    public CursorPageDto<UserDto> searchUsers(
            String textSearch,
            Role role,
            Boolean active,
            LocalDateTime cursorCreatedAt,
            Long cursorId,
            int requestedSize
    ) {
        int size = Math.min(Math.max(requestedSize, 1), 100);
        String trimmedSearch = textSearch != null ? textSearch.trim().toLowerCase(Locale.ROOT) : "";

        // Fast path: full email lookup uses the UNIQUE B-tree index on users(email) in < 1ms
        // instead of intersecting common domain trigrams (e.g. '@example.com') across 1M+ rows.
        if (cursorCreatedAt == null && cursorId == null && FULL_EMAIL_PATTERN.matcher(trimmedSearch).matches()) {
            CursorPageDto<UserDto> exactMatch = searchExactEmail(trimmedSearch, role, active, size);
            if (!exactMatch.getContent().isEmpty()) {
                return exactMatch;
            }
        }

        StringBuilder sql = new StringBuilder("""
                SELECT u.id, u.email, u.first_name, u.last_name, u.profile_picture_url,
                       u.role, u.active, u.created_at, c.card_number
                FROM users u
                LEFT JOIN credit_cards c ON u.credit_card_id = c.id
                """);

        List<String> conditions = new ArrayList<>();
        Map<String, Object> params = new HashMap<>();

        boolean hasSearch = !trimmedSearch.isEmpty();

        // 1. Adaptive text search strategy based on input shape
        if (hasSearch) {
            if (trimmedSearch.contains("@")) {
                // Email-specific query: hit only the email GIN trigram index
                conditions.add("lower(u.email) LIKE :emailPattern");
                params.put("emailPattern", "%" + trimmedSearch + "%");
            } else {
                String[] tokens = trimmedSearch.split("\\s+");
                if (tokens.length == 2) {
                    // Two-word full-name search: match (first + last) in either order
                    conditions.add("((lower(u.first_name) LIKE :token0 AND lower(u.last_name) LIKE :token1) " +
                            "OR (lower(u.first_name) LIKE :token1 AND lower(u.last_name) LIKE :token0))");
                    params.put("token0", "%" + tokens[0] + "%");
                    params.put("token1", "%" + tokens[1] + "%");
                } else {
                    // General partial match across first_name, last_name, and email (uses pg_trgm GIN indexes)
                    conditions.add("(lower(u.first_name) LIKE :searchPattern " +
                            "OR lower(u.last_name) LIKE :searchPattern " +
                            "OR lower(u.email) LIKE :searchPattern)");
                    params.put("searchPattern", "%" + trimmedSearch + "%");
                }
            }
        }

        // 2. Role filter
        if (role != null) {
            conditions.add("u.role = :role");
            params.put("role", role.name());
        }

        // 3. Active status filter
        if (active != null) {
            conditions.add("u.active = :active");
            params.put("active", active);
        }

        // 4. Keyset (cursor) pagination condition: O(log N) via composite (created_at DESC, id DESC) index
        if (cursorCreatedAt != null && cursorId != null) {
            conditions.add("(u.created_at, u.id) < (:cursorCreatedAt, :cursorId)");
            params.put("cursorCreatedAt", cursorCreatedAt);
            params.put("cursorId", cursorId);
        }

        if (!conditions.isEmpty()) {
            sql.append(" WHERE ").append(String.join(" AND ", conditions));
        }

        sql.append(" ORDER BY u.created_at DESC, u.id DESC LIMIT :limit");

        Query query = entityManager.createNativeQuery(sql.toString());
        params.forEach(query::setParameter);
        query.setParameter("limit", size + 1);

        @SuppressWarnings("unchecked")
        List<Object[]> rows = query.getResultList();

        boolean hasNext = rows.size() > size;
        if (hasNext) {
            rows = rows.subList(0, size);
        }

        List<UserDto> content = rows.stream()
                .map(this::mapRowToDto)
                .toList();

        LocalDateTime nextCursorCreatedAt = null;
        Long nextCursorId = null;
        if (hasNext && !content.isEmpty()) {
            UserDto lastItem = content.get(content.size() - 1);
            nextCursorCreatedAt = lastItem.getCreatedAt();
            nextCursorId = lastItem.getId();
        }

        Long estimatedTotal = (!hasSearch && role == null && active == null)
                ? getEstimatedUsersCount()
                : null;

        return CursorPageDto.<UserDto>builder()
                .content(content)
                .size(size)
                .hasNext(hasNext)
                .nextCursorCreatedAt(nextCursorCreatedAt)
                .nextCursorId(nextCursorId)
                .estimatedTotal(estimatedTotal)
                .build();
    }

    private CursorPageDto<UserDto> searchExactEmail(String email, Role role, Boolean active, int size) {
        StringBuilder sql = new StringBuilder("""
                SELECT u.id, u.email, u.first_name, u.last_name, u.profile_picture_url,
                       u.role, u.active, u.created_at, c.card_number
                FROM users u
                LEFT JOIN credit_cards c ON u.credit_card_id = c.id
                WHERE u.email = :email
                """);

        if (role != null) {
            sql.append(" AND u.role = :role");
        }
        if (active != null) {
            sql.append(" AND u.active = :active");
        }
        sql.append(" LIMIT 1");

        Query query = entityManager.createNativeQuery(sql.toString());
        query.setParameter("email", email);
        if (role != null) {
            query.setParameter("role", role.name());
        }
        if (active != null) {
            query.setParameter("active", active);
        }

        @SuppressWarnings("unchecked")
        List<Object[]> rows = query.getResultList();
        List<UserDto> content = rows.stream().map(this::mapRowToDto).toList();

        return CursorPageDto.<UserDto>builder()
                .content(content)
                .size(size)
                .hasNext(false)
                .nextCursorCreatedAt(null)
                .nextCursorId(null)
                .estimatedTotal(null)
                .build();
    }

    private Long getEstimatedUsersCount() {
        try {
            Object result = entityManager
                    .createNativeQuery("SELECT reltuples::bigint FROM pg_class WHERE relname = 'users'")
                    .getSingleResult();
            if (result instanceof Number num) {
                long estimate = num.longValue();
                return estimate >= 0 ? estimate : null;
            }
        } catch (Exception ignored) {
            // Non-critical metadata
        }
        return null;
    }

    private UserDto mapRowToDto(Object[] row) {
        Long id = ((Number) row[0]).longValue();
        String email = (String) row[1];
        String firstName = (String) row[2];
        String lastName = (String) row[3];
        String profilePictureUrl = (String) row[4];
        Role role = Role.valueOf((String) row[5]);
        boolean active = Boolean.TRUE.equals(row[6]);
        LocalDateTime createdAt = toLocalDateTime(row[7]);
        String cardNumber = (String) row[8];

        return UserDto.builder()
                .id(id)
                .email(email)
                .firstName(firstName)
                .lastName(lastName)
                .profilePictureUrl(profilePictureUrl)
                .role(role)
                .active(active)
                .createdAt(createdAt)
                .maskedCardNumber(maskCardNumber(cardNumber))
                .build();
    }

    private LocalDateTime toLocalDateTime(Object value) {
        if (value == null) {
            return null;
        }
        if (value instanceof LocalDateTime ldt) {
            return ldt;
        }
        if (value instanceof Timestamp ts) {
            return ts.toLocalDateTime();
        }
        if (value instanceof Instant instant) {
            return LocalDateTime.ofInstant(instant, ZoneId.systemDefault());
        }
        return LocalDateTime.parse(value.toString());
    }

    private String maskCardNumber(String fullCard) {
        if (fullCard == null || fullCard.isBlank()) {
            return "N/A";
        }
        if (fullCard.length() >= 4) {
            return "**** **** **** " + fullCard.substring(fullCard.length() - 4);
        }
        return fullCard;
    }
}
