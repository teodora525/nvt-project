package com.only_kicks.project.model;

import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.OnDelete;
import org.hibernate.annotations.OnDeleteAction;

@Entity
@Table(name = "sneaker_images")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class SneakerImage {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "sneaker_id", nullable = false)
    @OnDelete(action = OnDeleteAction.CASCADE)
    private Sneaker sneaker;

    @Column(nullable = false, length = 1000)
    private String imageUrl;

    @Column(nullable = false)
    private Integer displayOrder;
}
