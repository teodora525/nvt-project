package com.only_kicks.project.repository;

import com.only_kicks.project.model.Manufacturer;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface ManufacturerRepository extends JpaRepository<Manufacturer, Long> {
    boolean existsByNameIgnoreCase(String name);
    List<Manufacturer> findAllByOrderByNameAsc();
}
