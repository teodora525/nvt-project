package com.only_kicks.project.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class FactoryDto {
    private Long id;
    private String name;
    private String address;
    private String country;
    private String city;
    private Long version;
    private LocalDateTime createdAt;
    private LocalDateTime updatedAt;
}
