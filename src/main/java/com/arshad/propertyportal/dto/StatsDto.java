package com.arshad.propertyportal.dto;

import java.util.Map;

/** Admin dashboard numbers. */
public record StatsDto(
        long activeListings,
        long totalListings,
        long enquiries,
        Map<String, Long> listingsByCity,
        Map<String, Long> listingsByType,
        Map<String, Long> averageSalePriceByCity) {
}
