package com.only_kicks.project.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.Data;

@Data
public class FactoryUpdateRequestDto {

    @NotBlank(message = "Ime fabrike je obavezno")
    @Size(max = 255, message = "Ime fabrike može imati najviše 255 karaktera")
    private String name;

    @NotBlank(message = "Adresa fabrike je obavezna")
    @Size(max = 255, message = "Adresa fabrike može imati najviše 255 karaktera")
    private String address;

    @NotBlank(message = "Država je obavezna")
    @Size(max = 255, message = "Država može imati najviše 255 karaktera")
    private String country;

    @NotBlank(message = "Grad je obavezan")
    @Size(max = 255, message = "Grad može imati najviše 255 karaktera")
    private String city;

    @NotNull(message = "Verzija fabrike je obavezna radi sprečavanja poništavanja izmena")
    private Long version;
}
