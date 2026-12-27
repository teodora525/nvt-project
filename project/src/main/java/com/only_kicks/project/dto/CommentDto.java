package com.only_kicks.project.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class CommentDto {
    private Long id;
    private Long sneakerId;
    private Long parentId;
    private Long rootId;
    private int depth;

    private Long authorId;
    private String authorName;
    private String authorInitials;
    private String authorProfilePictureUrl;
    private boolean authorAdmin;

    private String content;
    private boolean deleted;
    private LocalDateTime createdAt;
    private LocalDateTime editedAt;

    @Builder.Default
    private List<CommentDto> replies = new ArrayList<>();
}
