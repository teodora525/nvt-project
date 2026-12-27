package com.only_kicks.project.service;

import com.only_kicks.project.dto.*;
import com.only_kicks.project.exception.ConflictException;
import com.only_kicks.project.exception.ResourceNotFoundException;
import com.only_kicks.project.model.Manufacturer;
import com.only_kicks.project.model.Sneaker;
import com.only_kicks.project.model.SneakerImage;
import com.only_kicks.project.model.SneakerSize;
import com.only_kicks.project.repository.ManufacturerRepository;
import com.only_kicks.project.repository.SneakerRepository;
import jakarta.persistence.EntityManager;
import jakarta.persistence.Query;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.*;

@Service
@RequiredArgsConstructor
@Slf4j
public class SneakerService {

    private static final int CARD_TOP_SIZES_LIMIT = 5;

    private final SneakerRepository sneakerRepository;
    private final ManufacturerRepository manufacturerRepository;
    private final MinioService minioService;
    private final EntityManager entityManager;

    @Transactional(readOnly = true)
    public List<ManufacturerDto> getAllManufacturers() {
        return manufacturerRepository.findAllByOrderByNameAsc().stream()
                .map(m -> ManufacturerDto.builder().id(m.getId()).name(m.getName()).build())
                .toList();
    }

    @Transactional(readOnly = true)
    public CursorPageDto<SneakerCardDto> searchSneakers(
            String textSearch,
            Long manufacturerId,
            Integer sizeFilter,
            Boolean inStockOnly,
            LocalDateTime cursorCreatedAt,
            Long cursorId,
            int requestedSize
    ) {
        int pageSize = Math.min(Math.max(requestedSize, 1), 60);
        String trimmedSearch = textSearch != null ? textSearch.trim().toLowerCase(Locale.ROOT) : "";
        boolean hasSearch = !trimmedSearch.isEmpty();
        boolean hasManufacturer = manufacturerId != null;
        boolean hasSize = sizeFilter != null;
        boolean onlyInStock = Boolean.TRUE.equals(inStockOnly);

        StringBuilder sql = new StringBuilder("""
                SELECT s.id, s.name, s.manufacturer_id, m.name AS manufacturer_name, s.version, s.created_at
                FROM sneakers s
                JOIN manufacturers m ON s.manufacturer_id = m.id
                """);

        List<String> conditions = new ArrayList<>();
        Map<String, Object> params = new HashMap<>();

        if (hasManufacturer) {
            conditions.add("s.manufacturer_id = :manufacturerId");
            params.put("manufacturerId", manufacturerId);
        }

        if (hasSize) {
            conditions.add("EXISTS (SELECT 1 FROM sneaker_sizes ss WHERE ss.sneaker_id = s.id AND ss.size = :sizeFilter AND ss.quantity > 0)");
            params.put("sizeFilter", sizeFilter);
        } else if (onlyInStock) {
            conditions.add("EXISTS (SELECT 1 FROM sneaker_sizes ss WHERE ss.sneaker_id = s.id AND ss.quantity > 0)");
        }

        if (hasSearch) {
            if (hasManufacturer) {
                conditions.add("lower(s.name) LIKE :searchPattern");
            } else {
                // Match sneaker name (GIN trigram index) OR manufacturer name (tiny lookup table)
                conditions.add("(lower(s.name) LIKE :searchPattern OR s.manufacturer_id IN (SELECT id FROM manufacturers WHERE lower(name) LIKE :searchPattern))");
            }
            params.put("searchPattern", "%" + trimmedSearch + "%");
        }

        if (cursorCreatedAt != null && cursorId != null) {
            conditions.add("(s.created_at, s.id) < (:cursorCreatedAt, :cursorId)");
            params.put("cursorCreatedAt", cursorCreatedAt);
            params.put("cursorId", cursorId);
        }

        if (!conditions.isEmpty()) {
            sql.append(" WHERE ").append(String.join(" AND ", conditions));
        }

        sql.append(" ORDER BY s.created_at DESC, s.id DESC LIMIT :limit");

        Query query = entityManager.createNativeQuery(sql.toString());
        params.forEach(query::setParameter);
        query.setParameter("limit", pageSize + 1);

        @SuppressWarnings("unchecked")
        List<Object[]> rows = query.getResultList();

        boolean hasNext = rows.size() > pageSize;
        if (hasNext) {
            rows = rows.subList(0, pageSize);
        }

        List<Long> sneakerIds = rows.stream()
                .map(r -> ((Number) r[0]).longValue())
                .toList();

        Map<Long, List<Integer>> availableSizesBySneaker = fetchAvailableSizesBatch(sneakerIds);
        Map<Long, List<String>> imagesBySneaker = fetchImagesBatch(sneakerIds);

        List<SneakerCardDto> content = rows.stream().map(row -> {
            Long id = ((Number) row[0]).longValue();
            List<Integer> allAvailable = availableSizesBySneaker.getOrDefault(id, List.of());
            List<Integer> topSizes = allAvailable.size() > CARD_TOP_SIZES_LIMIT
                    ? allAvailable.subList(0, CARD_TOP_SIZES_LIMIT)
                    : allAvailable;

            return SneakerCardDto.builder()
                    .id(id)
                    .name((String) row[1])
                    .manufacturerId(((Number) row[2]).longValue())
                    .manufacturerName((String) row[3])
                    .imageUrls(imagesBySneaker.getOrDefault(id, List.of()))
                    .topSizes(topSizes)
                    .totalAvailableSizes(allAvailable.size())
                    .version(((Number) row[4]).longValue())
                    .createdAt(toLocalDateTime(row[5]))
                    .build();
        }).toList();

        LocalDateTime nextCursorCreatedAt = null;
        Long nextCursorId = null;
        if (hasNext && !content.isEmpty()) {
            SneakerCardDto last = content.get(content.size() - 1);
            nextCursorCreatedAt = last.getCreatedAt();
            nextCursorId = last.getId();
        }

        Long estimatedTotal = (!hasSearch && !hasManufacturer && !hasSize && !onlyInStock)
                ? getEstimatedSneakersCount()
                : null;

        return CursorPageDto.<SneakerCardDto>builder()
                .content(content)
                .size(pageSize)
                .hasNext(hasNext)
                .nextCursorCreatedAt(nextCursorCreatedAt)
                .nextCursorId(nextCursorId)
                .estimatedTotal(estimatedTotal)
                .build();
    }

    @Transactional(readOnly = true)
    public SneakerDetailDto getSneakerDetails(Long id) {
        Sneaker sneaker = sneakerRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Patika sa ID #" + id + " ne postoji."));
        return mapToDetailDto(sneaker);
    }

    @Transactional
    public SneakerDetailDto createSneaker(SneakerCreateRequestDto request) {
        validateUniqueSizes(request.getSizes());

        Manufacturer manufacturer = manufacturerRepository.findById(request.getManufacturerId())
                .orElseThrow(() -> new ResourceNotFoundException("Izabrani proizvođač ne postoji."));

        List<String> newlyPromotedUrls = new ArrayList<>();
        List<String> finalImageUrls = new ArrayList<>();
        try {
            for (String rawUrl : request.getImageUrls()) {
                String trimmed = rawUrl.trim();
                String promoted = minioService.promoteTempObject(trimmed, "sneakers");
                if (!promoted.equals(trimmed)) {
                    newlyPromotedUrls.add(promoted);
                }
                finalImageUrls.add(promoted);
            }
        } catch (RuntimeException ex) {
            if (!newlyPromotedUrls.isEmpty()) {
                minioService.deleteObjectsByUrlsAsync(newlyPromotedUrls);
            }
            throw ex;
        }

        Sneaker sneaker = Sneaker.builder()
                .name(request.getName().trim())
                .manufacturer(manufacturer)
                .build();

        for (SneakerSizeDto sizeDto : request.getSizes()) {
            sneaker.getSizes().add(SneakerSize.builder()
                    .sneaker(sneaker)
                    .size(sizeDto.getSize())
                    .quantity(sizeDto.getQuantity())
                    .build());
        }

        for (int i = 0; i < finalImageUrls.size(); i++) {
            sneaker.getImages().add(SneakerImage.builder()
                    .sneaker(sneaker)
                    .imageUrl(finalImageUrls.get(i))
                    .displayOrder(i)
                    .build());
        }

        Sneaker saved = sneakerRepository.saveAndFlush(sneaker);

        registerMinioSynchronization(List.of(), newlyPromotedUrls);

        return mapToDetailDto(saved);
    }

    @Transactional
    public SneakerDetailDto updateSneaker(Long id, SneakerUpdateRequestDto request) {
        validateUniqueSizes(request.getSizes());

        Sneaker sneaker = sneakerRepository.findById(id)
                .orElseThrow(() -> {
                    cleanupTempUrlsIfAny(request.getImageUrls());
                    return new ResourceNotFoundException("Patika sa ID #" + id + " ne postoji ili je već obrisana.");
                });

        if (!request.getVersion().equals(sneaker.getVersion())) {
            cleanupTempUrlsIfAny(request.getImageUrls());
            throw new ConflictException(
                    "Patika je u međuvremenu izmenjena od strane drugog administratora. Osvežite podatke pre nove izmene."
            );
        }

        Manufacturer manufacturer = manufacturerRepository.findById(request.getManufacturerId())
                .orElseThrow(() -> {
                    cleanupTempUrlsIfAny(request.getImageUrls());
                    return new ResourceNotFoundException("Izabrani proizvođač ne postoji.");
                });

        Set<String> oldImageUrls = new LinkedHashSet<>();
        for (SneakerImage img : sneaker.getImages()) {
            oldImageUrls.add(img.getImageUrl());
        }

        List<String> newlyPromotedUrls = new ArrayList<>();
        List<String> finalImageUrls = new ArrayList<>();
        try {
            for (String rawUrl : request.getImageUrls()) {
                String trimmed = rawUrl.trim();
                String promoted = minioService.promoteTempObject(trimmed, "sneakers");
                if (!promoted.equals(trimmed)) {
                    newlyPromotedUrls.add(promoted);
                }
                finalImageUrls.add(promoted);
            }
        } catch (RuntimeException ex) {
            if (!newlyPromotedUrls.isEmpty()) {
                minioService.deleteObjectsByUrlsAsync(newlyPromotedUrls);
            }
            throw ex;
        }

        Set<String> keptSet = new HashSet<>(finalImageUrls);
        List<String> removedImageUrls = oldImageUrls.stream()
                .filter(url -> !keptSet.contains(url))
                .toList();

        sneaker.setName(request.getName().trim());
        sneaker.setManufacturer(manufacturer);

        // Replace sizes cleanly (flush clears before re-inserting so UNIQUE(sneaker_id, size) never collides)
        sneaker.getSizes().clear();
        sneaker.getImages().clear();
        entityManager.flush();

        for (SneakerSizeDto sizeDto : request.getSizes()) {
            sneaker.getSizes().add(SneakerSize.builder()
                    .sneaker(sneaker)
                    .size(sizeDto.getSize())
                    .quantity(sizeDto.getQuantity())
                    .build());
        }

        for (int i = 0; i < finalImageUrls.size(); i++) {
            sneaker.getImages().add(SneakerImage.builder()
                    .sneaker(sneaker)
                    .imageUrl(finalImageUrls.get(i))
                    .displayOrder(i)
                    .build());
        }

        // Force version bump even if only child sizes/images changed
        sneaker.setUpdatedAt(LocalDateTime.now());
        Sneaker updated = sneakerRepository.saveAndFlush(sneaker);

        // After DB commit: asynchronously delete removed images from MinIO; on rollback: delete newly promoted images
        registerMinioSynchronization(removedImageUrls, newlyPromotedUrls);

        return mapToDetailDto(updated);
    }

    @Transactional
    public void deleteSneaker(Long id) {
        @SuppressWarnings("unchecked")
        List<String> imageUrls = entityManager
                .createNativeQuery("SELECT image_url FROM sneaker_images WHERE sneaker_id = :id")
                .setParameter("id", id)
                .getResultList();

        entityManager.createNativeQuery("DELETE FROM comments WHERE sneaker_id = :id")
                .setParameter("id", id)
                .executeUpdate();
        entityManager.createNativeQuery("DELETE FROM sneaker_sizes WHERE sneaker_id = :id")
                .setParameter("id", id)
                .executeUpdate();
        entityManager.createNativeQuery("DELETE FROM sneaker_images WHERE sneaker_id = :id")
                .setParameter("id", id)
                .executeUpdate();

        int deletedCount = sneakerRepository.deleteByIdReturningCount(id);
        if (deletedCount == 0) {
            throw new ResourceNotFoundException("Patika sa ID #" + id + " ne postoji ili je već obrisana.");
        }

        // Asynchronously clean up all associated MinIO images only after DB commit succeeds
        registerMinioSynchronization(imageUrls, List.of());
    }

    private void registerMinioSynchronization(List<String> urlsToDeleteAfterCommit, List<String> urlsToDeleteOnRollback) {
        if (urlsToDeleteAfterCommit.isEmpty() && urlsToDeleteOnRollback.isEmpty()) {
            return;
        }
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() {
                    if (!urlsToDeleteAfterCommit.isEmpty()) {
                        minioService.deleteObjectsByUrlsAsync(urlsToDeleteAfterCommit);
                        log.info("Zakazano asinhrono brisanje {} starih/obrisanih slika patika iz MinIO-a", urlsToDeleteAfterCommit.size());
                    }
                }

                @Override
                public void afterCompletion(int status) {
                    if (status != STATUS_COMMITTED && !urlsToDeleteOnRollback.isEmpty()) {
                        minioService.deleteObjectsByUrlsAsync(urlsToDeleteOnRollback);
                        log.warn("Rollback patike: zakazano asinhrono brisanje {} novo-promotovanih slika iz MinIO-a", urlsToDeleteOnRollback.size());
                    }
                }
            });
        } else if (!urlsToDeleteAfterCommit.isEmpty()) {
            minioService.deleteObjectsByUrlsAsync(urlsToDeleteAfterCommit);
        }
    }

    private void cleanupTempUrlsIfAny(List<String> urls) {
        if (urls == null || urls.isEmpty()) return;
        List<String> tempUrls = urls.stream()
                .filter(minioService::isTempObjectUrl)
                .toList();
        if (!tempUrls.isEmpty()) {
            minioService.deleteObjectsByUrlsAsync(tempUrls);
        }
    }

    private void validateUniqueSizes(List<SneakerSizeDto> sizes) {
        Set<Integer> seen = new HashSet<>();
        for (SneakerSizeDto dto : sizes) {
            if (!seen.add(dto.getSize())) {
                throw new IllegalArgumentException("Duplirana veličina patike: " + dto.getSize());
            }
        }
    }

    private Map<Long, List<Integer>> fetchAvailableSizesBatch(List<Long> sneakerIds) {
        Map<Long, List<Integer>> result = new HashMap<>();
        if (sneakerIds.isEmpty()) {
            return result;
        }
        @SuppressWarnings("unchecked")
        List<Object[]> rows = entityManager
                .createNativeQuery("SELECT sneaker_id, size FROM sneaker_sizes WHERE sneaker_id IN (:ids) AND quantity > 0 ORDER BY sneaker_id, size ASC")
                .setParameter("ids", sneakerIds)
                .getResultList();

        for (Object[] row : rows) {
            Long sId = ((Number) row[0]).longValue();
            Integer size = ((Number) row[1]).intValue();
            result.computeIfAbsent(sId, k -> new ArrayList<>()).add(size);
        }
        return result;
    }

    private Map<Long, List<String>> fetchImagesBatch(List<Long> sneakerIds) {
        Map<Long, List<String>> result = new HashMap<>();
        if (sneakerIds.isEmpty()) {
            return result;
        }
        @SuppressWarnings("unchecked")
        List<Object[]> rows = entityManager
                .createNativeQuery("SELECT sneaker_id, image_url FROM sneaker_images WHERE sneaker_id IN (:ids) ORDER BY sneaker_id, display_order ASC")
                .setParameter("ids", sneakerIds)
                .getResultList();

        for (Object[] row : rows) {
            Long sId = ((Number) row[0]).longValue();
            String url = (String) row[1];
            result.computeIfAbsent(sId, k -> new ArrayList<>()).add(url);
        }
        return result;
    }

    private Long getEstimatedSneakersCount() {
        try {
            Object result = entityManager
                    .createNativeQuery("SELECT reltuples::bigint FROM pg_class WHERE relname = 'sneakers'")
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

    private SneakerDetailDto mapToDetailDto(Sneaker sneaker) {
        List<String> imageUrls = sneaker.getImages().stream()
                .sorted(Comparator.comparingInt(SneakerImage::getDisplayOrder))
                .map(SneakerImage::getImageUrl)
                .toList();

        List<SneakerSizeDto> sizes = sneaker.getSizes().stream()
                .sorted(Comparator.comparingInt(SneakerSize::getSize))
                .map(s -> SneakerSizeDto.builder().size(s.getSize()).quantity(s.getQuantity()).build())
                .toList();

        return SneakerDetailDto.builder()
                .id(sneaker.getId())
                .name(sneaker.getName())
                .manufacturerId(sneaker.getManufacturer().getId())
                .manufacturerName(sneaker.getManufacturer().getName())
                .imageUrls(imageUrls)
                .sizes(sizes)
                .version(sneaker.getVersion())
                .createdAt(sneaker.getCreatedAt())
                .updatedAt(sneaker.getUpdatedAt())
                .build();
    }

    private LocalDateTime toLocalDateTime(Object value) {
        if (value == null) return null;
        if (value instanceof LocalDateTime ldt) return ldt;
        if (value instanceof Timestamp ts) return ts.toLocalDateTime();
        if (value instanceof Instant instant) return LocalDateTime.ofInstant(instant, ZoneId.systemDefault());
        return LocalDateTime.parse(value.toString());
    }
}
