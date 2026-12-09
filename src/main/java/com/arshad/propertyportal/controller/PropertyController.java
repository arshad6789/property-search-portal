package com.arshad.propertyportal.controller;

import com.arshad.propertyportal.domain.ListingType;
import com.arshad.propertyportal.domain.PropertyType;
import com.arshad.propertyportal.dto.EnquiryDto;
import com.arshad.propertyportal.dto.EnquiryRequest;
import com.arshad.propertyportal.dto.PageResponse;
import com.arshad.propertyportal.dto.PropertyDto;
import com.arshad.propertyportal.dto.PropertyRequest;
import com.arshad.propertyportal.dto.SearchCriteria;
import com.arshad.propertyportal.service.PropertyService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.net.URI;

/** Public search plus agent/admin listing management. */
@RestController
@RequestMapping("/api/properties")
public class PropertyController {

    private final PropertyService service;

    public PropertyController(PropertyService service) {
        this.service = service;
    }

    @GetMapping
    public PageResponse<PropertyDto> search(
            @RequestParam(required = false) String q,
            @RequestParam(required = false) String city,
            @RequestParam(required = false) PropertyType type,
            @RequestParam(required = false) ListingType listingType,
            @RequestParam(required = false) Long minPrice,
            @RequestParam(required = false) Long maxPrice,
            @RequestParam(required = false) Integer minBedrooms,
            @RequestParam(required = false) Double lat,
            @RequestParam(required = false) Double lng,
            @RequestParam(required = false) Double radiusKm,
            @RequestParam(defaultValue = "newest") String sort,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "12") int size) {
        SearchCriteria criteria = new SearchCriteria(q, city, type, listingType, minPrice, maxPrice,
                minBedrooms, lat, lng, radiusKm, null, false);
        return service.search(criteria, sort, page, size);
    }

    @GetMapping("/{id}")
    public PropertyDto get(@PathVariable Long id) {
        return service.get(id);
    }

    @PostMapping
    @PreAuthorize("hasAnyRole('AGENT','ADMIN')")
    public ResponseEntity<PropertyDto> create(@Valid @RequestBody PropertyRequest request, Authentication auth) {
        PropertyDto created = service.create(request, auth);
        return ResponseEntity.created(URI.create("/api/properties/" + created.id())).body(created);
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasAnyRole('AGENT','ADMIN')")
    public PropertyDto update(@PathVariable Long id, @Valid @RequestBody PropertyRequest request,
                              Authentication auth) {
        return service.update(id, request, auth);
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasAnyRole('AGENT','ADMIN')")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable Long id, Authentication auth) {
        service.delete(id, auth);
    }

    @PostMapping("/{id}/enquiries")
    @ResponseStatus(HttpStatus.CREATED)
    public EnquiryDto enquire(@PathVariable Long id, @Valid @RequestBody EnquiryRequest request) {
        return service.addEnquiry(id, request);
    }
}
