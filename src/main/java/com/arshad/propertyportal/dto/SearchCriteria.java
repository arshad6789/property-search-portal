package com.arshad.propertyportal.dto;

import com.arshad.propertyportal.domain.ListingType;
import com.arshad.propertyportal.domain.PropertyType;

/**
 * Search filters. All fields are optional.
 * When {@code lat}, {@code lng} and {@code radiusKm} are all present the search is location based.
 */
public record SearchCriteria(
        String q,
        String city,
        PropertyType type,
        ListingType listingType,
        Long minPrice,
        Long maxPrice,
        Integer minBedrooms,
        Double lat,
        Double lng,
        Double radiusKm,
        String agent,
        boolean includeInactive) {

    public boolean isNearSearch() {
        return lat != null && lng != null && radiusKm != null && radiusKm > 0;
    }
}
