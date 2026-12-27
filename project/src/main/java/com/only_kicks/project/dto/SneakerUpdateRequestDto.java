package com.only_kicks.project.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.Data;

import java.util.List;

@Data
public class SneakerUpdateRequestDto {

    @NotBlank(message = "Naziv patike je obavezan")
    @Size(max = 255, message = "Naziv patike može imati najviše 255 karaktera")
    private String name;

    @NotNull(message = "Proizvođač je obavezan")
    private Long manufacturerId;

    @NotEmpty(message = "Potrebno je uneti bar jednu veličinu patike")
    @Valid
    private List<SneakerSizeDto> sizes;

    @NotEmpty(message = "Potrebno je okačiti najmanje 2 slike patike")
    @Size(min = 2, message = "Potrebno je okačiti najmanje 2 slike patike")
    private List<@NotBlank(message = "URL slike ne sme biti prazan") String> imageUrls;

    @NotNull(message = "Verzija patike je obavezna radi sprečavanja poništavanja izmena")
    private Long version;
}
