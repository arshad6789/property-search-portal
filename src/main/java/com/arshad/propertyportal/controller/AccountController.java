package com.arshad.propertyportal.controller;

import com.arshad.propertyportal.dto.EnquiryDto;
import com.arshad.propertyportal.dto.PageResponse;
import com.arshad.propertyportal.dto.PropertyDto;
import com.arshad.propertyportal.dto.SearchCriteria;
import com.arshad.propertyportal.dto.StatsDto;
import com.arshad.propertyportal.service.PropertyService;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.Map;

/** Endpoints for signed-in agents and admins. */
@RestController
@RequestMapping("/api")
public class AccountController {

    private final PropertyService service;

    public AccountController(PropertyService service) {
        this.service = service;
    }

    @GetMapping("/me")
    public Map<String, Object> me(Authentication auth) {
        List<String> roles = auth.getAuthorities().stream()
                .map(GrantedAuthority::getAuthority)
                .map(a -> a.replaceFirst("^ROLE_", ""))
                .toList();
        return Map.of("username", auth.getName(), "roles", roles);
    }

    /** An agent's own listings, any status. Admins see every listing. */
    @GetMapping("/my/listings")
    @PreAuthorize("hasAnyRole('AGENT','ADMIN')")
    public PageResponse<PropertyDto> myListings(Authentication auth,
                                                @RequestParam(defaultValue = "0") int page,
                                                @RequestParam(defaultValue = "50") int size) {
        String agent = PropertyService.isAdmin(auth) ? null : auth.getName();
        SearchCriteria criteria = new SearchCriteria(null, null, null, null, null, null, null,
                null, null, null, agent, true);
        return service.search(criteria, "newest", page, size);
    }

    @GetMapping("/enquiries")
    @PreAuthorize("hasAnyRole('AGENT','ADMIN')")
    public List<EnquiryDto> enquiries(Authentication auth) {
        return service.enquiriesFor(auth);
    }

    @GetMapping("/admin/stats")
    @PreAuthorize("hasRole('ADMIN')")
    public StatsDto stats() {
        return service.stats();
    }
}
