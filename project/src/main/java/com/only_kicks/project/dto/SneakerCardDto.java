package com.only_kicks.project.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;
import java.util.List;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class SneakerCardDto {
    private Long id;
    private String name;
    private Long manufacturerId;
    private String manufacturerName;
    private List<String> imageUrls;
    private List<Integer> topSizes;
    private int totalAvailableSizes;
    private Long version;
    private LocalDateTime createdAt;
}
