package com.only_kicks.project.repository;

import com.only_kicks.project.model.Sneaker;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

@Repository
public interface SneakerRepository extends JpaRepository<Sneaker, Long> {

    @Modifying
    @Query("DELETE FROM Sneaker s WHERE s.id = :id")
    int deleteByIdReturningCount(@Param("id") Long id);
}
