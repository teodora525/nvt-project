package com.only_kicks.project.model;

import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.OnDelete;
import org.hibernate.annotations.OnDeleteAction;

@Entity
@Table(
        name = "sneaker_sizes",
        uniqueConstraints = @UniqueConstraint(name = "uk_sneaker_sizes_sneaker_size", columnNames = {"sneaker_id", "size"})
)
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class SneakerSize {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "sneaker_id", nullable = false)
    @OnDelete(action = OnDeleteAction.CASCADE)
    private Sneaker sneaker;

    @Column(nullable = false)
    private Integer size;

    @Column(nullable = false)
    private Integer quantity;
}
