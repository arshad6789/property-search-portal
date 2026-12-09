package com.arshad.propertyportal.dto;

import com.arshad.propertyportal.domain.ListingStatus;
import com.arshad.propertyportal.domain.ListingType;
import com.arshad.propertyportal.domain.Property;
import com.arshad.propertyportal.domain.PropertyType;

import java.time.Instant;

/** Listing as returned by the API. {@code distanceKm} is set only for location searches. */
public record PropertyDto(
        Long id,
        String title,
        String city,
        String locality,
        PropertyType type,
        ListingType listingType,
        Long price,
        Integer bedrooms,
        Integer areaSqft,
        Double latitude,
        Double longitude,
        String description,
        ListingStatus status,
        String agent,
        Instant createdAt,
        Double distanceKm) {

    public static PropertyDto from(Property p) {
        return from(p, null);
    }

    public static PropertyDto from(Property p, Double distanceKm) {
        return new PropertyDto(p.getId(), p.getTitle(), p.getCity(), p.getLocality(), p.getType(),
                p.getListingType(), p.getPrice(), p.getBedrooms(), p.getAreaSqft(), p.getLatitude(),
                p.getLongitude(), p.getDescription(), p.getStatus(), p.getAgent(), p.getCreatedAt(),
                distanceKm == null ? null : Math.round(distanceKm * 10) / 10.0);
    }
}
