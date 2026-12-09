package com.arshad.propertyportal.repository;

import com.arshad.propertyportal.domain.Enquiry;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface EnquiryRepository extends JpaRepository<Enquiry, Long> {

    @EntityGraph(attributePaths = "property")
    List<Enquiry> findByProperty_AgentOrderByCreatedAtDesc(String agent);

    @EntityGraph(attributePaths = "property")
    List<Enquiry> findAllByOrderByCreatedAtDesc();

    void deleteByProperty_Id(Long propertyId);
}
