package com.only_kicks.project.controller;

import com.only_kicks.project.dto.CursorPageDto;
import com.only_kicks.project.dto.ManufacturerDto;
import com.only_kicks.project.dto.SneakerCardDto;
import com.only_kicks.project.dto.SneakerDetailDto;
import com.only_kicks.project.service.SneakerService;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDateTime;
import java.util.List;

@RestController
@RequestMapping("/api/sneakers")
@RequiredArgsConstructor
public class SneakerController {

    private final SneakerService sneakerService;

    @GetMapping
    public ResponseEntity<CursorPageDto<SneakerCardDto>> searchSneakers(
            @RequestParam(value = "search", required = false) String search,
            @RequestParam(value = "manufacturerId", required = false) Long manufacturerId,
            @RequestParam(value = "size", required = false) Integer sizeFilter,
            @RequestParam(value = "inStockOnly", required = false) Boolean inStockOnly,
            @RequestParam(value = "cursorCreatedAt", required = false)
            @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) LocalDateTime cursorCreatedAt,
            @RequestParam(value = "cursorId", required = false) Long cursorId,
            @RequestParam(value = "pageSize", defaultValue = "12") int pageSize
    ) {
        return ResponseEntity.ok(
                sneakerService.searchSneakers(search, manufacturerId, sizeFilter, inStockOnly, cursorCreatedAt, cursorId, pageSize)
        );
    }

    @GetMapping("/manufacturers")
    public ResponseEntity<List<ManufacturerDto>> getManufacturers() {
        return ResponseEntity.ok(sneakerService.getAllManufacturers());
    }

    @GetMapping("/{id}")
    public ResponseEntity<SneakerDetailDto> getSneakerDetails(@PathVariable("id") Long id) {
        return ResponseEntity.ok(sneakerService.getSneakerDetails(id));
    }
}
