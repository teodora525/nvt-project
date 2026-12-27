package com.only_kicks.project.dto;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class SneakerSizeDto {

    @NotNull(message = "Veličina je obavezna")
    @Min(value = 33, message = "Minimalna veličina patike je 33")
    @Max(value = 47, message = "Maksimalna veličina patike je 47")
    private Integer size;

    @NotNull(message = "Količina je obavezna")
    @Min(value = 0, message = "Količina ne može biti negativna")
    private Integer quantity;
}
