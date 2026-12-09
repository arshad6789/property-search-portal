package com.arshad.propertyportal.service;

import com.arshad.propertyportal.domain.Enquiry;
import com.arshad.propertyportal.domain.ListingStatus;
import com.arshad.propertyportal.domain.ListingType;
import com.arshad.propertyportal.domain.Property;
import com.arshad.propertyportal.dto.EnquiryDto;
import com.arshad.propertyportal.dto.EnquiryRequest;
import com.arshad.propertyportal.dto.PageResponse;
import com.arshad.propertyportal.dto.PropertyDto;
import com.arshad.propertyportal.dto.PropertyRequest;
import com.arshad.propertyportal.dto.SearchCriteria;
import com.arshad.propertyportal.dto.StatsDto;
import com.arshad.propertyportal.exception.NotFoundException;
import com.arshad.propertyportal.repository.EnquiryRepository;
import com.arshad.propertyportal.repository.PropertyRepository;
import com.arshad.propertyportal.repository.PropertySpecifications;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import java.util.stream.Collectors;

@Service
@Transactional(readOnly = true)
public class PropertyService {

    public static final int MAX_PAGE_SIZE = 50;

    private final PropertyRepository properties;
    private final EnquiryRepository enquiries;

    public PropertyService(PropertyRepository properties, EnquiryRepository enquiries) {
        this.properties = properties;
        this.enquiries = enquiries;
    }

    /** Filtered, sorted and paged search. Location searches are sorted by distance unless another sort is given. */
    public PageResponse<PropertyDto> search(SearchCriteria criteria, String sort, int page, int size) {
        int p = Math.max(0, page);
        int s = Math.min(Math.max(1, size), MAX_PAGE_SIZE);

        if (criteria.isNearSearch()) {
            List<PropertyDto> matches = properties.findAll(PropertySpecifications.matching(criteria)).stream()
                    .filter(x -> x.getLatitude() != null && x.getLongitude() != null)
                    .map(x -> PropertyDto.from(x, GeoUtils.haversineKm(
                            criteria.lat(), criteria.lng(), x.getLatitude(), x.getLongitude())))
                    .filter(d -> d.distanceKm() <= criteria.radiusKm())
                    .sorted(comparatorFor(sort))
                    .toList();
            int from = Math.min(p * s, matches.size());
            int to = Math.min(from + s, matches.size());
            int pages = (int) Math.ceil(matches.size() / (double) s);
            return new PageResponse<>(matches.subList(from, to), p, s, matches.size(), pages);
        }

        Page<Property> result = properties.findAll(
                PropertySpecifications.matching(criteria), PageRequest.of(p, s, sortFor(sort)));
        return new PageResponse<>(result.map(PropertyDto::from).getContent(), p, s,
                result.getTotalElements(), result.getTotalPages());
    }

    public PropertyDto get(Long id) {
        return PropertyDto.from(find(id));
    }

    @Transactional
    public PropertyDto create(PropertyRequest req, Authentication auth) {
        Property p = new Property();
        apply(p, req);
        p.setAgent(auth.getName());
        p.setCreatedAt(Instant.now());
        if (p.getStatus() == null) {
            p.setStatus(ListingStatus.ACTIVE);
        }
        return PropertyDto.from(properties.save(p));
    }

    @Transactional
    public PropertyDto update(Long id, PropertyRequest req, Authentication auth) {
        Property p = find(id);
        checkCanEdit(p, auth);
        apply(p, req);
        return PropertyDto.from(p);
    }

    @Transactional
    public void delete(Long id, Authentication auth) {
        Property p = find(id);
        checkCanEdit(p, auth);
        enquiries.deleteByProperty_Id(id);
        properties.delete(p);
    }

    @Transactional
    public EnquiryDto addEnquiry(Long propertyId, EnquiryRequest req) {
        Property p = find(propertyId);
        if (p.getStatus() != ListingStatus.ACTIVE) {
            throw new IllegalStateException("This listing is no longer taking enquiries");
        }
        Enquiry e = new Enquiry();
        e.setProperty(p);
        e.setName(req.name().trim());
        e.setEmail(req.email().trim());
        e.setPhone(req.phone() == null || req.phone().isBlank() ? null : req.phone().trim());
        e.setMessage(req.message().trim());
        e.setCreatedAt(Instant.now());
        return EnquiryDto.from(enquiries.save(e));
    }

    /** Agents see enquiries on their own listings; admins see all. */
    public List<EnquiryDto> enquiriesFor(Authentication auth) {
        List<Enquiry> list = isAdmin(auth)
                ? enquiries.findAllByOrderByCreatedAtDesc()
                : enquiries.findByProperty_AgentOrderByCreatedAtDesc(auth.getName());
        return list.stream().map(EnquiryDto::from).toList();
    }

    public StatsDto stats() {
        List<Property> all = properties.findAll();
        List<Property> active = all.stream().filter(p -> p.getStatus() == ListingStatus.ACTIVE).toList();

        Map<String, Long> byCity = active.stream()
                .collect(Collectors.groupingBy(Property::getCity, TreeMap::new, Collectors.counting()));
        Map<String, Long> byType = active.stream()
                .collect(Collectors.groupingBy(p -> p.getType().name(), TreeMap::new, Collectors.counting()));
        Map<String, Long> avgSale = active.stream()
                .filter(p -> p.getListingType() == ListingType.SALE)
                .collect(Collectors.groupingBy(Property::getCity, TreeMap::new,
                        Collectors.averagingLong(Property::getPrice)))
                .entrySet().stream()
                .collect(Collectors.toMap(Map.Entry::getKey, e -> Math.round(e.getValue()),
                        (a, b) -> a, LinkedHashMap::new));

        return new StatsDto(active.size(), all.size(), enquiries.count(), byCity, byType, avgSale);
    }

    public static boolean isAdmin(Authentication auth) {
        return auth != null && auth.getAuthorities().stream()
                .anyMatch(a -> "ROLE_ADMIN".equals(a.getAuthority()));
    }

    private Property find(Long id) {
        return properties.findById(id).orElseThrow(() -> new NotFoundException("Property " + id + " not found"));
    }

    private void checkCanEdit(Property p, Authentication auth) {
        if (!isAdmin(auth) && !p.getAgent().equals(auth.getName())) {
            throw new AccessDeniedException("You can only change your own listings");
        }
    }

    private static void apply(Property p, PropertyRequest r) {
        p.setTitle(r.title().trim());
        p.setCity(r.city().trim());
        p.setLocality(r.locality() == null ? null : r.locality().trim());
        p.setType(r.type());
        p.setListingType(r.listingType());
        p.setPrice(r.price());
        p.setBedrooms(r.bedrooms());
        p.setAreaSqft(r.areaSqft());
        p.setLatitude(r.latitude());
        p.setLongitude(r.longitude());
        p.setDescription(r.description());
        if (r.status() != null) {
            p.setStatus(r.status());
        }
    }

    private static Sort sortFor(String sort) {
        Sort byId = Sort.by(Sort.Direction.DESC, "id");
        if ("price_asc".equals(sort)) {
            return Sort.by(Sort.Direction.ASC, "price").and(byId);
        }
        if ("price_desc".equals(sort)) {
            return Sort.by(Sort.Direction.DESC, "price").and(byId);
        }
        return Sort.by(Sort.Direction.DESC, "createdAt").and(byId);
    }

    private static Comparator<PropertyDto> comparatorFor(String sort) {
        if ("price_asc".equals(sort)) {
            return Comparator.comparing(PropertyDto::price);
        }
        if ("price_desc".equals(sort)) {
            return Comparator.comparing(PropertyDto::price).reversed();
        }
        if ("newest".equals(sort)) {
            return Comparator.comparing(PropertyDto::createdAt).reversed();
        }
        return Comparator.comparing(PropertyDto::distanceKm);
    }
}
