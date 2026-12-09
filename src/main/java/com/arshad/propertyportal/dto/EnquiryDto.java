package com.arshad.propertyportal.dto;

import com.arshad.propertyportal.domain.Enquiry;

import java.time.Instant;

public record EnquiryDto(
        Long id,
        Long propertyId,
        String propertyTitle,
        String name,
        String email,
        String phone,
        String message,
        Instant createdAt) {

    public static EnquiryDto from(Enquiry e) {
        return new EnquiryDto(e.getId(), e.getProperty().getId(), e.getProperty().getTitle(),
                e.getName(), e.getEmail(), e.getPhone(), e.getMessage(), e.getCreatedAt());
    }
}
