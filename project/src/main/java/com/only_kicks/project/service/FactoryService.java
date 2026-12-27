package com.only_kicks.project.service;

import com.only_kicks.project.dto.CursorPageDto;
import com.only_kicks.project.dto.FactoryDto;
import com.only_kicks.project.dto.FactoryRequestDto;
import com.only_kicks.project.dto.FactoryUpdateRequestDto;
import com.only_kicks.project.exception.ConflictException;
import com.only_kicks.project.exception.ResourceNotFoundException;
import com.only_kicks.project.model.Factory;
import com.only_kicks.project.repository.FactoryRepository;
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
public class FactoryService {

    private final FactoryRepository factoryRepository;
    private final EntityManager entityManager;

    @Transactional
    public FactoryDto createFactory(FactoryRequestDto request) {
        Factory factory = Factory.builder()
                .name(request.getName().trim())
                .address(request.getAddress().trim())
                .country(request.getCountry().trim())
                .city(request.getCity().trim())
                .build();

        Factory saved = factoryRepository.saveAndFlush(factory);
        return mapEntityToDto(saved);
    }

    @Transactional(readOnly = true)
    public FactoryDto getFactoryById(Long id) {
        Factory factory = factoryRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Fabrika sa ID #" + id + " ne postoji."));
        return mapEntityToDto(factory);
    }

    @Transactional
    public FactoryDto updateFactory(Long id, FactoryUpdateRequestDto request) {
        Factory factory = factoryRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Fabrika sa ID #" + id + " ne postoji ili je već obrisana."));

        // Explicit version check ensures stale edits are rejected immediately with 409 Conflict
        // while Hibernate @Version also enforces DB-level optimistic locking under concurrent writes.
        if (!request.getVersion().equals(factory.getVersion())) {
            throw new ConflictException(
                    "Fabrika je u međuvremenu izmenjena od strane drugog administratora. Osvežite podatke pre nove izmene."
            );
        }

        factory.setName(request.getName().trim());
        factory.setAddress(request.getAddress().trim());
        factory.setCountry(request.getCountry().trim());
        factory.setCity(request.getCity().trim());

        Factory updated = factoryRepository.saveAndFlush(factory);
        return mapEntityToDto(updated);
    }

    @Transactional
    public void deleteFactory(Long id) {
        // Atomic physical delete: guarantees 404 Not Found if factory does not exist or was concurrently deleted
        int deletedCount = factoryRepository.deleteByIdReturningCount(id);
        if (deletedCount == 0) {
            throw new ResourceNotFoundException("Fabrika sa ID #" + id + " ne postoji ili je već obrisana.");
        }
    }

    @Transactional(readOnly = true)
    public CursorPageDto<FactoryDto> searchFactories(
            String textSearch,
            String country,
            String city,
            LocalDateTime cursorCreatedAt,
            Long cursorId,
            int requestedSize
    ) {
        int size = Math.min(Math.max(requestedSize, 1), 100);

        String trimmedSearch = textSearch != null ? textSearch.trim().toLowerCase(Locale.ROOT) : "";
        String trimmedCountry = country != null ? country.trim().toLowerCase(Locale.ROOT) : "";
        String trimmedCity = city != null ? city.trim().toLowerCase(Locale.ROOT) : "";

        boolean hasSearch = !trimmedSearch.isEmpty();
        boolean hasCountry = !trimmedCountry.isEmpty();
        boolean hasCity = !trimmedCity.isEmpty();

        StringBuilder sql = new StringBuilder("""
                SELECT f.id, f.name, f.address, f.country, f.city, f.version, f.created_at, f.updated_at
                FROM factories f
                """);

        List<String> conditions = new ArrayList<>();
        Map<String, Object> params = new HashMap<>();

        // 1. Exact case-insensitive country filter (uses composite B-tree index)
        if (hasCountry) {
            conditions.add("lower(f.country) = :country");
            params.put("country", trimmedCountry);
        }

        // 2. Exact case-insensitive city filter (uses composite or city B-tree index)
        if (hasCity) {
            conditions.add("lower(f.city) = :city");
            params.put("city", trimmedCity);
        }

        // 3. Partial text search across name and address (uses GIN pg_trgm indexes)
        if (hasSearch) {
            conditions.add("(lower(f.name) LIKE :searchPattern OR lower(f.address) LIKE :searchPattern)");
            params.put("searchPattern", "%" + trimmedSearch + "%");
        }

        // 4. Keyset (cursor) pagination: O(log N) regardless of page depth
        if (cursorCreatedAt != null && cursorId != null) {
            conditions.add("(f.created_at, f.id) < (:cursorCreatedAt, :cursorId)");
            params.put("cursorCreatedAt", cursorCreatedAt);
            params.put("cursorId", cursorId);
        }

        if (!conditions.isEmpty()) {
            sql.append(" WHERE ").append(String.join(" AND ", conditions));
        }

        sql.append(" ORDER BY f.created_at DESC, f.id DESC LIMIT :limit");

        Query query = entityManager.createNativeQuery(sql.toString());
        params.forEach(query::setParameter);
        query.setParameter("limit", size + 1);

        @SuppressWarnings("unchecked")
        List<Object[]> rows = query.getResultList();

        boolean hasNext = rows.size() > size;
        if (hasNext) {
            rows = rows.subList(0, size);
        }

        List<FactoryDto> content = rows.stream()
                .map(this::mapRowToDto)
                .toList();

        LocalDateTime nextCursorCreatedAt = null;
        Long nextCursorId = null;
        if (hasNext && !content.isEmpty()) {
            FactoryDto lastItem = content.get(content.size() - 1);
            nextCursorCreatedAt = lastItem.getCreatedAt();
            nextCursorId = lastItem.getId();
        }

        Long estimatedTotal = (!hasSearch && !hasCountry && !hasCity)
                ? getEstimatedFactoriesCount()
                : null;

        return CursorPageDto.<FactoryDto>builder()
                .content(content)
                .size(size)
                .hasNext(hasNext)
                .nextCursorCreatedAt(nextCursorCreatedAt)
                .nextCursorId(nextCursorId)
                .estimatedTotal(estimatedTotal)
                .build();
    }

    @Transactional(readOnly = true)
    public List<String> getAvailableCountries() {
        @SuppressWarnings("unchecked")
        List<String> countries = entityManager
                .createNativeQuery("SELECT DISTINCT country FROM factories ORDER BY country ASC LIMIT 200")
                .getResultList();
        return countries;
    }

    @Transactional(readOnly = true)
    public List<String> getAvailableCities(String country) {
        if (country != null && !country.trim().isEmpty()) {
            @SuppressWarnings("unchecked")
            List<String> cities = entityManager
                    .createNativeQuery("SELECT DISTINCT city FROM factories WHERE lower(country) = :country ORDER BY city ASC LIMIT 200")
                    .setParameter("country", country.trim().toLowerCase(Locale.ROOT))
                    .getResultList();
            return cities;
        }
        @SuppressWarnings("unchecked")
        List<String> cities = entityManager
                .createNativeQuery("SELECT DISTINCT city FROM factories ORDER BY city ASC LIMIT 200")
                .getResultList();
        return cities;
    }

    private Long getEstimatedFactoriesCount() {
        try {
            Object result = entityManager
                    .createNativeQuery("SELECT reltuples::bigint FROM pg_class WHERE relname = 'factories'")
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

    private FactoryDto mapEntityToDto(Factory factory) {
        return FactoryDto.builder()
                .id(factory.getId())
                .name(factory.getName())
                .address(factory.getAddress())
                .country(factory.getCountry())
                .city(factory.getCity())
                .version(factory.getVersion())
                .createdAt(factory.getCreatedAt())
                .updatedAt(factory.getUpdatedAt())
                .build();
    }

    private FactoryDto mapRowToDto(Object[] row) {
        return FactoryDto.builder()
                .id(((Number) row[0]).longValue())
                .name((String) row[1])
                .address((String) row[2])
                .country((String) row[3])
                .city((String) row[4])
                .version(((Number) row[5]).longValue())
                .createdAt(toLocalDateTime(row[6]))
                .updatedAt(toLocalDateTime(row[7]))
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
}
