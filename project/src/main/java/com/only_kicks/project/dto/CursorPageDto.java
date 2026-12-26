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
public class CursorPageDto<T> {
    private List<T> content;
    private int size;
    private boolean hasNext;
    private LocalDateTime nextCursorCreatedAt;
    private Long nextCursorId;
    private Long estimatedTotal;
}
