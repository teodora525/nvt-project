package com.only_kicks.project.controller;

import com.only_kicks.project.dto.SneakerCreateRequestDto;
import com.only_kicks.project.dto.SneakerDetailDto;
import com.only_kicks.project.dto.SneakerUpdateRequestDto;
import com.only_kicks.project.service.SneakerService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/admin/sneakers")
@RequiredArgsConstructor
@PreAuthorize("hasAuthority('ROLE_ADMIN')")
public class AdminSneakerController {

    private final SneakerService sneakerService;

    @PostMapping
    public ResponseEntity<SneakerDetailDto> createSneaker(@Valid @RequestBody SneakerCreateRequestDto request) {
        SneakerDetailDto created = sneakerService.createSneaker(request);
        return ResponseEntity.status(HttpStatus.CREATED).body(created);
    }

    @PutMapping("/{id}")
    public ResponseEntity<SneakerDetailDto> updateSneaker(
            @PathVariable("id") Long id,
            @Valid @RequestBody SneakerUpdateRequestDto request
    ) {
        return ResponseEntity.ok(sneakerService.updateSneaker(id, request));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> deleteSneaker(@PathVariable("id") Long id) {
        sneakerService.deleteSneaker(id);
        return ResponseEntity.noContent().build();
    }
}
