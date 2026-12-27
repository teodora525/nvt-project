package com.only_kicks.project.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.Data;

@Data
public class CommentUpdateRequestDto {

    @NotBlank(message = "Sadržaj komentara je obavezan")
    @Size(max = 2000, message = "Komentar može imati najviše 2000 karaktera")
    private String content;
}
