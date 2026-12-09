package com.arshad.propertyportal.dto;

import com.arshad.propertyportal.domain.ListingStatus;
import com.arshad.propertyportal.domain.ListingType;
import com.arshad.propertyportal.domain.PropertyType;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;

/** Body for creating or updating a listing. */
public record PropertyRequest(
        @NotBlank @Size(max = 120) String title,
        @NotBlank @Size(max = 60) String city,
        @Size(max = 80) String locality,
        @NotNull PropertyType type,
        @NotNull ListingType listingType,
        @NotNull @Positive Long price,
        @Min(0) @Max(20) Integer bedrooms,
        @Positive @Max(1_000_000) Integer areaSqft,
        @DecimalMin("-90.0") @DecimalMax("90.0") Double latitude,
        @DecimalMin("-180.0") @DecimalMax("180.0") Double longitude,
        @Size(max = 2000) String description,
        ListingStatus status) {
}
