package com.arshad.propertyportal.repository;

import com.arshad.propertyportal.domain.ListingStatus;
import com.arshad.propertyportal.domain.Property;
import com.arshad.propertyportal.dto.SearchCriteria;
import com.arshad.propertyportal.service.GeoUtils;
import jakarta.persistence.criteria.Predicate;
import org.springframework.data.jpa.domain.Specification;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/** Builds the dynamic WHERE clause for property search from optional filters. */
public final class PropertySpecifications {

    private PropertySpecifications() {
    }

    public static Specification<Property> matching(SearchCriteria c) {
        return (root, query, cb) -> {
            List<Predicate> where = new ArrayList<>();

            if (!c.includeInactive()) {
                where.add(cb.equal(root.get("status"), ListingStatus.ACTIVE));
            }
            if (hasText(c.city())) {
                where.add(cb.equal(cb.lower(root.<String>get("city")), c.city().trim().toLowerCase(Locale.ROOT)));
            }
            if (hasText(c.q())) {
                String like = "%" + escapeLike(c.q().trim().toLowerCase(Locale.ROOT)) + "%";
                where.add(cb.or(
                        cb.like(cb.lower(root.<String>get("title")), like, '\\'),
                        cb.like(cb.lower(root.<String>get("locality")), like, '\\'),
                        cb.like(cb.lower(root.<String>get("city")), like, '\\')));
            }
            if (c.type() != null) {
                where.add(cb.equal(root.get("type"), c.type()));
            }
            if (c.listingType() != null) {
                where.add(cb.equal(root.get("listingType"), c.listingType()));
            }
            if (c.minPrice() != null) {
                where.add(cb.greaterThanOrEqualTo(root.<Long>get("price"), c.minPrice()));
            }
            if (c.maxPrice() != null) {
                where.add(cb.lessThanOrEqualTo(root.<Long>get("price"), c.maxPrice()));
            }
            if (c.minBedrooms() != null) {
                where.add(cb.greaterThanOrEqualTo(root.<Integer>get("bedrooms"), c.minBedrooms()));
            }
            if (hasText(c.agent())) {
                where.add(cb.equal(root.get("agent"), c.agent()));
            }
            if (c.isNearSearch()) {
                // Cheap bounding-box pre-filter in SQL; the exact radius is checked in Java.
                double[] box = GeoUtils.boundingBox(c.lat(), c.lng(), c.radiusKm());
                where.add(cb.between(root.<Double>get("latitude"), box[0], box[1]));
                where.add(cb.between(root.<Double>get("longitude"), box[2], box[3]));
            }
            return cb.and(where.toArray(new Predicate[0]));
        };
    }

    private static boolean hasText(String s) {
        return s != null && !s.isBlank();
    }

    private static String escapeLike(String s) {
        return s.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_");
    }
}
