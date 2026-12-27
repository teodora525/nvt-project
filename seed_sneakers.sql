-- ====================================================================
-- OnlyKicks - Seed Script for 500,000 Sneakers & 2,500,000 Sizes (Req 3.1.3 & 3.5)
-- ====================================================================

CREATE EXTENSION IF NOT EXISTS pg_trgm;

DO $$
DECLARE
    start_time timestamp;
    end_time timestamp;
    sneaker_count int := 500000;
    manufacturer_ids bigint[];
    m_count int;
    sneaker_start_id bigint;
BEGIN
    start_time := clock_timestamp();
    RAISE NOTICE 'Starting sneakers seed (500,000 sneakers + 2,500,000 sizes)...';

    -- Ensure predefined manufacturers exist
    INSERT INTO manufacturers (name)
    SELECT v.name
    FROM (VALUES
        ('Nike'), ('Adidas'), ('New Balance'), ('Puma'), ('Converse'),
        ('Vans'), ('Reebok'), ('ASICS'), ('Jordan'), ('Under Armour')
    ) AS v(name)
    WHERE NOT EXISTS (SELECT 1 FROM manufacturers m WHERE lower(m.name) = lower(v.name));

    SELECT ARRAY_AGG(id ORDER BY id) INTO manufacturer_ids FROM manufacturers;
    m_count := array_length(manufacturer_ids, 1);

    SELECT COALESCE(MAX(id), 0) INTO sneaker_start_id FROM sneakers;

    -- ----------------------------------------------------------------
    -- A. INSERT 500,000 SNEAKERS
    -- ----------------------------------------------------------------
    RAISE NOTICE 'Inserting 500,000 sneakers...';
    INSERT INTO sneakers (name, manufacturer_id, version, created_at, updated_at)
    SELECT
        (ARRAY[
            'Air Max', 'Dunk Low', 'Ultraboost', 'Gel-Kayano', 'Chuck Taylor',
            'Old Skool', 'Club C', 'RS-X', '574 Classic', 'Air Force 1',
            'Retro High', 'Samba OG', 'Gazelle', 'Pegasus', '990v6',
            'Suede Classic', 'Curry Flow', 'Superstar', 'Cortez', 'Blazer Mid'
        ])[(i % 20) + 1]
        || ' '
        || (ARRAY[
            'Infrared', 'Panda', 'Triple White', 'Shadow', 'University Blue',
            'Bred', 'Oreo', 'Volt', 'Sail', 'Mocha',
            'Crimson', 'Emerald', 'Graphite', 'Obsidian', 'Phantom'
        ])[((i / 20) % 15) + 1]
        || ' #' || i,
        manufacturer_ids[(i % m_count) + 1],
        0,
        NOW() - ((sneaker_count - i) || ' seconds')::interval,
        NOW() - ((sneaker_count - i) || ' seconds')::interval
    FROM generate_series(1, sneaker_count) AS i;

    -- ----------------------------------------------------------------
    -- B. INSERT 2,500,000 SNEAKER SIZES (5 distinct random sizes 33..47 per sneaker, qty >= 5)
    -- ----------------------------------------------------------------
    RAISE NOTICE 'Inserting 2,500,000 sneaker sizes (5 distinct sizes per sneaker)...';
    INSERT INTO sneaker_sizes (sneaker_id, size, quantity)
    SELECT
        s.id,
        33 + ((((s.id * 7 + (s.id / 17)) % 15) + k * ((ARRAY[1, 2, 4, 7, 8, 11, 13, 14])[(s.id % 8) + 1])) % 15)::int,
        5 + ((s.id + k * 3) % 46)::int
    FROM sneakers s
    CROSS JOIN generate_series(0, 4) AS k
    WHERE s.id > sneaker_start_id;

    -- ----------------------------------------------------------------
    -- C. INSERT DEMO IMAGES FOR THE NEWEST 200 SNEAKERS (for catalog & carousel showcase)
    -- ----------------------------------------------------------------
    RAISE NOTICE 'Inserting demo images for the newest 200 sneakers...';
    INSERT INTO sneaker_images (sneaker_id, image_url, display_order)
    SELECT
        s.id,
        (ARRAY[
            'https://images.unsplash.com/photo-1542291026-7eec264c27ff?w=900',
            'https://images.unsplash.com/photo-1600185365926-3a2ce3cdb9eb?w=900',
            'https://images.unsplash.com/photo-1552346154-21d32810aba3?w=900',
            'https://images.unsplash.com/photo-1595950653106-6c9ebd614d3a?w=900',
            'https://images.unsplash.com/photo-1606107557195-0e29a4b5b4aa?w=900',
            'https://images.unsplash.com/photo-1549298916-b41d501d3772?w=900'
        ])[((s.id + img_idx) % 6) + 1],
        img_idx
    FROM (
        SELECT id FROM sneakers WHERE id > sneaker_start_id ORDER BY id DESC LIMIT 200
    ) s
    CROSS JOIN generate_series(0, 2) AS img_idx;

    end_time := clock_timestamp();
    RAISE NOTICE 'Sneakers seed completed successfully in %', (end_time - start_time);
END $$;

-- --------------------------------------------------------------------
-- CREATE INDEXES FOR ULTRA-FAST SERVER-SIDE FILTERING & KEYSET PAGINATION
-- --------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_sneakers_name_trgm ON sneakers USING gin (lower(name) gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_sneakers_created_at_id ON sneakers (created_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS idx_sneakers_manufacturer_created_at_id ON sneakers (manufacturer_id, created_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS idx_sneaker_sizes_sneaker_id_qty ON sneaker_sizes (sneaker_id, size) WHERE quantity > 0;
CREATE INDEX IF NOT EXISTS idx_sneaker_sizes_size_sneaker_qty ON sneaker_sizes (size, sneaker_id) WHERE quantity > 0;
CREATE INDEX IF NOT EXISTS idx_sneaker_images_sneaker_order ON sneaker_images (sneaker_id, display_order);

ANALYZE manufacturers;
ANALYZE sneakers;
ANALYZE sneaker_sizes;
ANALYZE sneaker_images;
