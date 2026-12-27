package com.only_kicks.project.repository;

import com.only_kicks.project.model.Factory;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

@Repository
public interface FactoryRepository extends JpaRepository<Factory, Long> {

    @Modifying
    @Query("DELETE FROM Factory f WHERE f.id = :id")
    int deleteByIdReturningCount(@Param("id") Long id);
}
