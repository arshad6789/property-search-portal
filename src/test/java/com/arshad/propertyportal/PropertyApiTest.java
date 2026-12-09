package com.arshad.propertyportal;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.transaction.annotation.Transactional;

import static org.hamcrest.Matchers.everyItem;
import static org.hamcrest.Matchers.greaterThan;
import static org.hamcrest.Matchers.hasItem;
import static org.hamcrest.Matchers.is;
import static org.hamcrest.Matchers.lessThanOrEqualTo;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.httpBasic;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@Transactional
class PropertyApiTest {

    private static final String LISTING = """
            {"title":"Test flat","city":"Kochi","locality":"Kaloor","type":"APARTMENT","listingType":"SALE",
             "price":5000000,"bedrooms":2,"areaSqft":900,"latitude":9.99,"longitude":76.29}
            """;

    @Autowired
    MockMvc mvc;

    @Test
    void searchByCityReturnsOnlyThatCity() throws Exception {
        mvc.perform(get("/api/properties").param("city", "kochi").param("size", "50"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalItems", greaterThan(0)))
                .andExpect(jsonPath("$.items[*].city", everyItem(is("Kochi"))));
    }

    @Test
    void priceAndBedroomFiltersApply() throws Exception {
        mvc.perform(get("/api/properties")
                        .param("listingType", "SALE").param("maxPrice", "7000000").param("minBedrooms", "2"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items[*].price", everyItem(lessThanOrEqualTo(7000000))))
                .andExpect(jsonPath("$.items[*].listingType", everyItem(is("SALE"))));
    }

    @Test
    void nearSearchStaysInsideRadiusAndReportsDistance() throws Exception {
        mvc.perform(get("/api/properties")
                        .param("lat", "9.4981").param("lng", "76.3388").param("radiusKm", "15"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items[*].city", everyItem(is("Alappuzha"))))
                .andExpect(jsonPath("$.items[*].distanceKm", everyItem(lessThanOrEqualTo(15.0))));
    }

    @Test
    void creatingAListingNeedsSignIn() throws Exception {
        mvc.perform(post("/api/properties").contentType(MediaType.APPLICATION_JSON).content(LISTING))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void agentCanCreateButOtherAgentCannotEditAndAdminCan() throws Exception {
        MvcResult created = mvc.perform(post("/api/properties").with(httpBasic("anu.agent", "agent123"))
                        .contentType(MediaType.APPLICATION_JSON).content(LISTING))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.agent", is("anu.agent")))
                .andReturn();
        String id = created.getResponse().getContentAsString().replaceAll(".*\"id\":(\\d+).*", "$1");

        mvc.perform(put("/api/properties/" + id).with(httpBasic("vivek.agent", "agent123"))
                        .contentType(MediaType.APPLICATION_JSON).content(LISTING))
                .andExpect(status().isForbidden());

        mvc.perform(put("/api/properties/" + id).with(httpBasic("admin", "admin123"))
                        .contentType(MediaType.APPLICATION_JSON).content(LISTING.replace("Test flat", "Renamed")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.title", is("Renamed")));

        mvc.perform(delete("/api/properties/" + id).with(httpBasic("anu.agent", "agent123")))
                .andExpect(status().isNoContent());
    }

    @Test
    void invalidListingReturnsFieldErrors() throws Exception {
        mvc.perform(post("/api/properties").with(httpBasic("anu.agent", "agent123"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"title\":\"\",\"city\":\"Kochi\",\"type\":\"APARTMENT\",\"listingType\":\"SALE\",\"price\":-5}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errors.title").exists())
                .andExpect(jsonPath("$.errors.price").exists());
    }

    @Test
    void enquiryIsPublicAndVisibleToTheOwningAgentOnly() throws Exception {
        mvc.perform(post("/api/properties/1/enquiries").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"Test Buyer\",\"email\":\"buyer@example.com\",\"message\":\"Still available?\"}"))
                .andExpect(status().isCreated());

        mvc.perform(get("/api/enquiries").with(httpBasic("anu.agent", "agent123")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[*].name", hasItem("Test Buyer")));

        mvc.perform(get("/api/admin/stats").with(httpBasic("anu.agent", "agent123")))
                .andExpect(status().isForbidden());

        mvc.perform(get("/api/admin/stats").with(httpBasic("admin", "admin123")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.activeListings", greaterThan(0)));
    }
}
