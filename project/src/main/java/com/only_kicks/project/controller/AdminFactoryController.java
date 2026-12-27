package com.only_kicks.project.controller;

import com.only_kicks.project.dto.CursorPageDto;
import com.only_kicks.project.dto.FactoryDto;
import com.only_kicks.project.dto.FactoryRequestDto;
import com.only_kicks.project.dto.FactoryUpdateRequestDto;
import com.only_kicks.project.service.FactoryService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDateTime;
import java.util.List;

@RestController
@RequestMapping("/api/admin/factories")
@RequiredArgsConstructor
@PreAuthorize("hasAuthority('ROLE_ADMIN')")
public class AdminFactoryController {

    private final FactoryService factoryService;

    @GetMapping
    public ResponseEntity<CursorPageDto<FactoryDto>> searchFactories(
            @RequestParam(value = "search", required = false) String search,
            @RequestParam(value = "country", required = false) String country,
            @RequestParam(value = "city", required = false) String city,
            @RequestParam(value = "cursorCreatedAt", required = false)
            @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) LocalDateTime cursorCreatedAt,
            @RequestParam(value = "cursorId", required = false) Long cursorId,
            @RequestParam(value = "size", defaultValue = "10") int size
    ) {
        return ResponseEntity.ok(
                factoryService.searchFactories(search, country, city, cursorCreatedAt, cursorId, size)
        );
    }

    @GetMapping("/countries")
    public ResponseEntity<List<String>> getCountries() {
        return ResponseEntity.ok(factoryService.getAvailableCountries());
    }

    @GetMapping("/cities")
    public ResponseEntity<List<String>> getCities(@RequestParam(value = "country", required = false) String country) {
        return ResponseEntity.ok(factoryService.getAvailableCities(country));
    }

    @GetMapping("/{id}")
    public ResponseEntity<FactoryDto> getFactoryById(@PathVariable("id") Long id) {
        return ResponseEntity.ok(factoryService.getFactoryById(id));
    }

    @PostMapping
    public ResponseEntity<FactoryDto> createFactory(@Valid @RequestBody FactoryRequestDto request) {
        FactoryDto created = factoryService.createFactory(request);
        return ResponseEntity.status(HttpStatus.CREATED).body(created);
    }

    @PutMapping("/{id}")
    public ResponseEntity<FactoryDto> updateFactory(
            @PathVariable("id") Long id,
            @Valid @RequestBody FactoryUpdateRequestDto request
    ) {
        return ResponseEntity.ok(factoryService.updateFactory(id, request));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> deleteFactory(@PathVariable("id") Long id) {
        factoryService.deleteFactory(id);
        return ResponseEntity.noContent().build();
    }
}
