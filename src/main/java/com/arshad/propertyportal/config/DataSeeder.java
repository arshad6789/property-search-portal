package com.arshad.propertyportal.config;

import com.arshad.propertyportal.domain.Enquiry;
import com.arshad.propertyportal.domain.ListingStatus;
import com.arshad.propertyportal.domain.ListingType;
import com.arshad.propertyportal.domain.Property;
import com.arshad.propertyportal.domain.PropertyType;
import com.arshad.propertyportal.repository.EnquiryRepository;
import com.arshad.propertyportal.repository.PropertyRepository;
import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.CommandLineRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.io.IOException;
import java.io.InputStream;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;

/**
 * Loads sample listings on first start. The same JSON files power the web UI's demo mode,
 * so the API and the static demo always show the same data.
 */
@Component
@ConditionalOnProperty(name = "app.seed.enabled", havingValue = "true", matchIfMissing = true)
public class DataSeeder implements CommandLineRunner {

    private static final Logger log = LoggerFactory.getLogger(DataSeeder.class);

    private final PropertyRepository properties;
    private final EnquiryRepository enquiries;
    private final ObjectMapper mapper;

    public DataSeeder(PropertyRepository properties, EnquiryRepository enquiries, ObjectMapper mapper) {
        this.properties = properties;
        this.enquiries = enquiries;
        this.mapper = mapper;
    }

    @Override
    @Transactional
    public void run(String... args) throws IOException {
        if (properties.count() > 0) {
            return;
        }
        Instant now = Instant.now();
        List<Property> saved = new ArrayList<>();
        for (SeedProperty s : read("static/data/properties.json", new TypeReference<List<SeedProperty>>() { })) {
            Property p = new Property();
            p.setTitle(s.title());
            p.setCity(s.city());
            p.setLocality(s.locality());
            p.setType(s.type());
            p.setListingType(s.listingType());
            p.setPrice(s.price());
            p.setBedrooms(s.bedrooms());
            p.setAreaSqft(s.areaSqft());
            p.setLatitude(s.latitude());
            p.setLongitude(s.longitude());
            p.setDescription(s.description());
            p.setAgent(s.agent());
            p.setStatus(s.status() == null ? ListingStatus.ACTIVE : s.status());
            p.setCreatedAt(now.minus(s.daysAgo(), ChronoUnit.DAYS));
            saved.add(properties.save(p));
        }
        for (SeedEnquiry s : read("static/data/enquiries.json", new TypeReference<List<SeedEnquiry>>() { })) {
            Enquiry e = new Enquiry();
            e.setProperty(saved.get(s.propertyIndex()));
            e.setName(s.name());
            e.setEmail(s.email());
            e.setPhone(s.phone());
            e.setMessage(s.message());
            e.setCreatedAt(now.minus(s.hoursAgo(), ChronoUnit.HOURS));
            enquiries.save(e);
        }
        log.info("Seeded {} properties and {} enquiries", saved.size(), enquiries.count());
    }

    private <T> T read(String path, TypeReference<T> type) throws IOException {
        try (InputStream in = new ClassPathResource(path).getInputStream()) {
            return mapper.readValue(in, type);
        }
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    record SeedProperty(String title, String city, String locality, PropertyType type, ListingType listingType,
                        Long price, Integer bedrooms, Integer areaSqft, Double latitude, Double longitude,
                        String description, String agent, ListingStatus status, int daysAgo) {
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    record SeedEnquiry(int propertyIndex, String name, String email, String phone, String message, int hoursAgo) {
    }
}
