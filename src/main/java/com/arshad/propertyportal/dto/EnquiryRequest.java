package com.arshad.propertyportal.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

public record EnquiryRequest(
        @NotBlank @Size(max = 80) String name,
        @NotBlank @Email @Size(max = 120) String email,
        @Pattern(regexp = "^$|^[0-9+ ()-]{7,20}$", message = "must be a valid phone number") String phone,
        @NotBlank @Size(max = 1000) String message) {
}
