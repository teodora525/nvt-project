package com.only_kicks.project.controller;

import com.only_kicks.project.dto.CommentCreateRequestDto;
import com.only_kicks.project.dto.CommentDto;
import com.only_kicks.project.dto.CommentUpdateRequestDto;
import com.only_kicks.project.dto.CursorPageDto;
import com.only_kicks.project.model.User;
import com.only_kicks.project.service.CommentService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDateTime;
import java.util.Map;

@RestController
@RequestMapping("/api")
@RequiredArgsConstructor
public class CommentController {

    private final CommentService commentService;

    @GetMapping("/sneakers/{sneakerId}/comments")
    public ResponseEntity<CursorPageDto<CommentDto>> getComments(
            @PathVariable("sneakerId") Long sneakerId,
            @RequestParam(value = "cursorCreatedAt", required = false)
            @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) LocalDateTime cursorCreatedAt,
            @RequestParam(value = "cursorId", required = false) Long cursorId,
            @RequestParam(value = "size", defaultValue = "20") int size
    ) {
        return ResponseEntity.ok(
                commentService.getCommentsForSneaker(sneakerId, cursorCreatedAt, cursorId, size)
        );
    }

    @PostMapping("/sneakers/{sneakerId}/comments")
    public ResponseEntity<CommentDto> createComment(
            @PathVariable("sneakerId") Long sneakerId,
            @Valid @RequestBody CommentCreateRequestDto request,
            @AuthenticationPrincipal User currentUser
    ) {
        CommentDto created = commentService.createComment(sneakerId, request, currentUser);
        return ResponseEntity.status(HttpStatus.CREATED).body(created);
    }

    @PutMapping("/comments/{commentId}")
    public ResponseEntity<CommentDto> updateComment(
            @PathVariable("commentId") Long commentId,
            @Valid @RequestBody CommentUpdateRequestDto request,
            @AuthenticationPrincipal User currentUser
    ) {
        return ResponseEntity.ok(commentService.updateComment(commentId, request, currentUser));
    }

    @DeleteMapping("/comments/{commentId}")
    public ResponseEntity<Map<String, Object>> deleteComment(
            @PathVariable("commentId") Long commentId,
            @RequestParam(value = "cascade", defaultValue = "false") boolean cascade,
            @AuthenticationPrincipal User currentUser
    ) {
        return ResponseEntity.ok(commentService.deleteComment(commentId, cascade, currentUser));
    }
}
