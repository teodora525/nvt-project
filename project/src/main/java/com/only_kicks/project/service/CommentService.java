package com.only_kicks.project.service;

import com.only_kicks.project.dto.CommentCreateRequestDto;
import com.only_kicks.project.dto.CommentDto;
import com.only_kicks.project.dto.CommentUpdateRequestDto;
import com.only_kicks.project.dto.CursorPageDto;
import com.only_kicks.project.exception.ResourceNotFoundException;
import com.only_kicks.project.model.Comment;
import com.only_kicks.project.model.Role;
import com.only_kicks.project.model.Sneaker;
import com.only_kicks.project.model.User;
import com.only_kicks.project.repository.CommentRepository;
import com.only_kicks.project.repository.SneakerRepository;
import jakarta.persistence.EntityManager;
import jakarta.persistence.Query;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.*;

@Service
@RequiredArgsConstructor
public class CommentService {

    private static final String DELETED_PLACEHOLDER = "[Komentar je obrisan]";

    private final CommentRepository commentRepository;
    private final SneakerRepository sneakerRepository;
    private final EntityManager entityManager;

    /**
     * Loads a keyset-paginated slice of top-level comments (newest first) along with all their
     * nested replies (up to depth 5) in exactly TWO indexed flat SQL queries (zero N+1, zero DB recursion),
     * then reconstructs the comment tree in memory in O(N).
     */
    @Transactional(readOnly = true)
    public CursorPageDto<CommentDto> getCommentsForSneaker(
            Long sneakerId,
            LocalDateTime cursorCreatedAt,
            Long cursorId,
            int requestedSize
    ) {
        if (!sneakerRepository.existsById(sneakerId)) {
            throw new ResourceNotFoundException("Patika sa ID #" + sneakerId + " ne postoji.");
        }

        int pageSize = Math.min(Math.max(requestedSize, 1), 50);

        StringBuilder rootSql = new StringBuilder("""
                SELECT c.id, c.sneaker_id, c.parent_id, c.root_id, c.depth,
                       c.author_id, u.first_name, u.last_name, u.profile_picture_url, u.role,
                       c.content, c.deleted, c.created_at, c.edited_at
                FROM comments c
                JOIN users u ON c.author_id = u.id
                WHERE c.sneaker_id = :sneakerId AND c.parent_id IS NULL
                """);

        if (cursorCreatedAt != null && cursorId != null) {
            rootSql.append(" AND (c.created_at, c.id) < (:cursorCreatedAt, :cursorId)");
        }
        rootSql.append(" ORDER BY c.created_at DESC, c.id DESC LIMIT :limit");

        Query rootQuery = entityManager.createNativeQuery(rootSql.toString());
        rootQuery.setParameter("sneakerId", sneakerId);
        if (cursorCreatedAt != null && cursorId != null) {
            rootQuery.setParameter("cursorCreatedAt", cursorCreatedAt);
            rootQuery.setParameter("cursorId", cursorId);
        }
        rootQuery.setParameter("limit", pageSize + 1);

        @SuppressWarnings("unchecked")
        List<Object[]> rootRows = rootQuery.getResultList();

        boolean hasNext = rootRows.size() > pageSize;
        if (hasNext) {
            rootRows = rootRows.subList(0, pageSize);
        }

        List<CommentDto> roots = new ArrayList<>(rootRows.size());
        Map<Long, CommentDto> nodesById = new HashMap<>();
        List<Long> rootIds = new ArrayList<>(rootRows.size());

        for (Object[] row : rootRows) {
            CommentDto dto = mapRowToDto(row);
            roots.add(dto);
            nodesById.put(dto.getId(), dto);
            rootIds.add(dto.getId());
        }

        if (!rootIds.isEmpty()) {
            // Single flat indexed query for ALL descendants (depth 2..5) of this page's root comments
            @SuppressWarnings("unchecked")
            List<Object[]> childRows = entityManager.createNativeQuery("""
                    SELECT c.id, c.sneaker_id, c.parent_id, c.root_id, c.depth,
                           c.author_id, u.first_name, u.last_name, u.profile_picture_url, u.role,
                           c.content, c.deleted, c.created_at, c.edited_at
                    FROM comments c
                    JOIN users u ON c.author_id = u.id
                    WHERE c.root_id IN (:rootIds)
                    ORDER BY c.depth ASC, c.created_at DESC, c.id DESC
                    """)
                    .setParameter("rootIds", rootIds)
                    .getResultList();

            // Reconstruct hierarchy in O(N): depth ASC guarantees every parent is already in nodesById
            for (Object[] row : childRows) {
                CommentDto child = mapRowToDto(row);
                nodesById.put(child.getId(), child);
                CommentDto parent = nodesById.get(child.getParentId());
                if (parent != null) {
                    parent.getReplies().add(child);
                }
            }
        }

        LocalDateTime nextCursorCreatedAt = null;
        Long nextCursorId = null;
        if (hasNext && !roots.isEmpty()) {
            CommentDto lastRoot = roots.get(roots.size() - 1);
            nextCursorCreatedAt = lastRoot.getCreatedAt();
            nextCursorId = lastRoot.getId();
        }

        return CursorPageDto.<CommentDto>builder()
                .content(roots)
                .size(pageSize)
                .hasNext(hasNext)
                .nextCursorCreatedAt(nextCursorCreatedAt)
                .nextCursorId(nextCursorId)
                .estimatedTotal(null)
                .build();
    }

    @Transactional
    public CommentDto createComment(Long sneakerId, CommentCreateRequestDto request, User currentUser) {
        Sneaker sneaker = sneakerRepository.findById(sneakerId)
                .orElseThrow(() -> new ResourceNotFoundException("Patika sa ID #" + sneakerId + " ne postoji."));

        Comment parent = null;
        int depth = 1;
        Long rootId = null;

        if (request.getParentId() != null) {
            parent = commentRepository.findById(request.getParentId())
                    .orElseThrow(() -> new ResourceNotFoundException("Natkomentar sa ID #" + request.getParentId() + " ne postoji."));

            if (!parent.getSneaker().getId().equals(sneakerId)) {
                throw new IllegalArgumentException("Natkomentar ne pripada izabranoj patici.");
            }
            if (parent.isDeleted()) {
                throw new IllegalArgumentException("Ne možete odgovoriti na obrisan komentar.");
            }
            depth = parent.getDepth() + 1;
            if (depth > Comment.MAX_DEPTH) {
                throw new IllegalArgumentException(
                        "Maksimalna dubina podkomentara je " + Comment.MAX_DEPTH + " nivoa."
                );
            }
            rootId = (parent.getRootId() != null) ? parent.getRootId() : parent.getId();
        }

        Comment comment = Comment.builder()
                .sneaker(sneaker)
                .author(currentUser)
                .parent(parent)
                .rootId(rootId)
                .depth(depth)
                .content(request.getContent().trim())
                .deleted(false)
                .build();

        Comment saved = commentRepository.saveAndFlush(comment);
        return mapEntityToDto(saved);
    }

    @Transactional
    public CommentDto updateComment(Long commentId, CommentUpdateRequestDto request, User currentUser) {
        Comment comment = commentRepository.findById(commentId)
                .orElseThrow(() -> new ResourceNotFoundException("Komentar sa ID #" + commentId + " ne postoji."));

        if (comment.isDeleted()) {
            throw new IllegalArgumentException("Obrisani komentar ne može biti izmenjen.");
        }

        // Strict privilege check: only the author may edit their own comment text
        if (!comment.getAuthor().getId().equals(currentUser.getId())) {
            throw new IllegalStateException("Možete izmeniti samo sopstvene komentare.");
        }

        comment.setContent(request.getContent().trim());
        comment.setEditedAt(LocalDateTime.now());

        Comment updated = commentRepository.saveAndFlush(comment);
        return mapEntityToDto(updated);
    }

    @Transactional
    public Map<String, Object> deleteComment(Long commentId, boolean cascade, User currentUser) {
        Comment comment = commentRepository.findById(commentId)
                .orElseThrow(() -> new ResourceNotFoundException("Komentar sa ID #" + commentId + " ne postoji ili je već obrisan."));

        boolean isAdmin = currentUser.getRole() == Role.ROLE_ADMIN;
        boolean isAuthor = comment.getAuthor().getId().equals(currentUser.getId());

        if (!isAdmin && !isAuthor) {
            throw new IllegalStateException("Nemate dozvolu za brisanje tuđeg komentara.");
        }

        Long parentId = comment.getParent() != null ? comment.getParent().getId() : null;

        if (cascade) {
            if (!isAdmin) {
                throw new IllegalStateException("Samo administrator može kaskadno obrisati celu nit komentara.");
            }
            // Physically delete the comment and its entire subtree via PostgreSQL recursive CTE
            int deletedRows = entityManager.createNativeQuery("""
                    WITH RECURSIVE subtree AS (
                        SELECT id FROM comments WHERE id = :targetId
                        UNION ALL
                        SELECT c.id FROM comments c INNER JOIN subtree s ON c.parent_id = s.id
                    )
                    DELETE FROM comments WHERE id IN (SELECT id FROM subtree)
                    """)
                    .setParameter("targetId", commentId)
                    .executeUpdate();

            pruneEmptyDeletedAncestors(parentId);

            return Map.of(
                    "mode", "CASCADE_DELETED",
                    "deletedCount", deletedRows,
                    "message", "Komentar i svi njegovi podkomentari su trajno obrisani."
            );
        }

        boolean hasReplies = commentRepository.existsByParentId(commentId);
        if (hasReplies) {
            // Preserve subtree discussion by replacing parent content with a soft-deleted tombstone
            comment.setDeleted(true);
            comment.setContent(DELETED_PLACEHOLDER);
            comment.setEditedAt(null);
            commentRepository.saveAndFlush(comment);

            return Map.of(
                    "mode", "SOFT_DELETED",
                    "deletedCount", 1,
                    "message", "Komentar je označen kao obrisan, dok su podkomentari sačuvani."
            );
        }

        // Leaf comment: physically delete and prune any empty soft-deleted ancestors
        entityManager.createNativeQuery("DELETE FROM comments WHERE id = :id")
                .setParameter("id", commentId)
                .executeUpdate();
        entityManager.flush();

        pruneEmptyDeletedAncestors(parentId);

        return Map.of(
                "mode", "HARD_DELETED",
                "deletedCount", 1,
                "message", "Komentar je trajno obrisan."
        );
    }

    /**
     * Walks up the ancestor chain after a leaf/subtree physical deletion and removes any
     * soft-deleted parent comments that no longer have any remaining child replies.
     */
    private void pruneEmptyDeletedAncestors(Long startParentId) {
        Long currentId = startParentId;
        while (currentId != null) {
            Optional<Comment> opt = commentRepository.findById(currentId);
            if (opt.isEmpty()) {
                break;
            }
            Comment ancestor = opt.get();
            if (!ancestor.isDeleted() || commentRepository.existsByParentId(currentId)) {
                break;
            }
            Long nextParentId = ancestor.getParent() != null ? ancestor.getParent().getId() : null;
            entityManager.createNativeQuery("DELETE FROM comments WHERE id = :id")
                    .setParameter("id", currentId)
                    .executeUpdate();
            entityManager.flush();
            currentId = nextParentId;
        }
    }

    private CommentDto mapEntityToDto(Comment c) {
        User author = c.getAuthor();
        boolean deleted = c.isDeleted();
        String fullName = (author.getFirstName() + " " + author.getLastName()).trim();

        return CommentDto.builder()
                .id(c.getId())
                .sneakerId(c.getSneaker().getId())
                .parentId(c.getParent() != null ? c.getParent().getId() : null)
                .rootId(c.getRootId())
                .depth(c.getDepth())
                .authorId(deleted ? null : author.getId())
                .authorName(deleted ? "Obrisan komentar" : fullName)
                .authorInitials(deleted ? "×" : buildInitials(author.getFirstName(), author.getLastName()))
                .authorProfilePictureUrl(deleted ? null : author.getProfilePictureUrl())
                .authorAdmin(!deleted && author.getRole() == Role.ROLE_ADMIN)
                .content(deleted ? DELETED_PLACEHOLDER : c.getContent())
                .deleted(deleted)
                .createdAt(c.getCreatedAt())
                .editedAt(deleted ? null : c.getEditedAt())
                .replies(new ArrayList<>())
                .build();
    }

    private CommentDto mapRowToDto(Object[] row) {
        Long id = ((Number) row[0]).longValue();
        Long sneakerId = ((Number) row[1]).longValue();
        Long parentId = row[2] != null ? ((Number) row[2]).longValue() : null;
        Long rootId = row[3] != null ? ((Number) row[3]).longValue() : null;
        int depth = ((Number) row[4]).intValue();
        Long authorId = ((Number) row[5]).longValue();
        String firstName = (String) row[6];
        String lastName = (String) row[7];
        String profilePic = (String) row[8];
        Role authorRole = Role.valueOf((String) row[9]);
        String content = (String) row[10];
        boolean deleted = Boolean.TRUE.equals(row[11]);
        LocalDateTime createdAt = toLocalDateTime(row[12]);
        LocalDateTime editedAt = toLocalDateTime(row[13]);

        String fullName = ((firstName != null ? firstName : "") + " " + (lastName != null ? lastName : "")).trim();

        return CommentDto.builder()
                .id(id)
                .sneakerId(sneakerId)
                .parentId(parentId)
                .rootId(rootId)
                .depth(depth)
                .authorId(deleted ? null : authorId)
                .authorName(deleted ? "Obrisan komentar" : fullName)
                .authorInitials(deleted ? "×" : buildInitials(firstName, lastName))
                .authorProfilePictureUrl(deleted ? null : profilePic)
                .authorAdmin(!deleted && authorRole == Role.ROLE_ADMIN)
                .content(deleted ? DELETED_PLACEHOLDER : content)
                .deleted(deleted)
                .createdAt(createdAt)
                .editedAt(deleted ? null : editedAt)
                .replies(new ArrayList<>())
                .build();
    }

    private String buildInitials(String firstName, String lastName) {
        String f = (firstName != null && !firstName.isBlank()) ? firstName.substring(0, 1).toUpperCase() : "";
        String l = (lastName != null && !lastName.isBlank()) ? lastName.substring(0, 1).toUpperCase() : "";
        String combined = f + l;
        return combined.isEmpty() ? "?" : combined;
    }

    private LocalDateTime toLocalDateTime(Object value) {
        if (value == null) return null;
        if (value instanceof LocalDateTime ldt) return ldt;
        if (value instanceof Timestamp ts) return ts.toLocalDateTime();
        if (value instanceof Instant instant) return LocalDateTime.ofInstant(instant, ZoneId.systemDefault());
        return LocalDateTime.parse(value.toString());
    }
}
