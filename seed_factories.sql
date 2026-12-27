-- ====================================================================
-- OnlyKicks - Seed Script for 50,000 Factories (Req 3.1.2 & 3.5)
-- ====================================================================

CREATE EXTENSION IF NOT EXISTS pg_trgm;

DO $$
DECLARE
    start_time timestamp;
    end_time timestamp;
    factory_count int := 50000;
BEGIN
    start_time := clock_timestamp();
    RAISE NOTICE 'Starting factories seed (50,000 factories)...';

    INSERT INTO factories (name, address, country, city, version, created_at, updated_at)
    SELECT
        (ARRAY[
            'OnlyKicks Plant', 'Apex Footwear', 'Stride Works', 'Velocity Sole',
            'UrbanStep Factory', 'PrimeKicks Hub', 'AirCraft Manufacturing', 'FlexLine Workshop',
            'NordicShoe Works', 'GlobalKicks Facility'
        ])[(i % 10) + 1] || ' #' || i,
        (ARRAY[
            'Industrial Zone', 'Logistics Park', 'Manufacturing Blvd', 'Tech Park Way',
            'Commerce Avenue', 'Factory Road', 'Craftsman Street', 'Innovation Drive'
        ])[(i % 8) + 1] || ' ' || ((i % 250) + 1),
        loc.country,
        loc.city,
        0,
        NOW() - (i || ' seconds')::interval,
        NOW() - (i || ' seconds')::interval
    FROM generate_series(1, factory_count) AS i
    CROSS JOIN LATERAL (
        SELECT
            (ARRAY[
                'Serbia', 'Serbia', 'Serbia',
                'Germany', 'Germany', 'Germany',
                'Italy', 'Italy', 'Italy',
                'Vietnam', 'Vietnam', 'Vietnam',
                'China', 'China', 'China',
                'Indonesia', 'Indonesia',
                'Portugal', 'Portugal',
                'Spain', 'Spain',
                'Turkey', 'Turkey',
                'USA', 'USA',
                'Poland', 'Romania', 'France', 'Netherlands', 'Japan'
            ])[(i % 30) + 1] AS country,
            (ARRAY[
                'Belgrade', 'Novi Sad', 'Nis',
                'Berlin', 'Munich', 'Hamburg',
                'Milan', 'Turin', 'Bologna',
                'Ho Chi Minh City', 'Hanoi', 'Da Nang',
                'Shenzhen', 'Guangzhou', 'Putian',
                'Jakarta', 'Surabaya',
                'Porto', 'Lisbon',
                'Madrid', 'Valencia',
                'Istanbul', 'Izmir',
                'Portland', 'Chicago',
                'Warsaw', 'Bucharest', 'Lyon', 'Rotterdam', 'Osaka'
            ])[(i % 30) + 1] AS city
    ) AS loc;

    end_time := clock_timestamp();
    RAISE NOTICE 'Factories seed completed successfully in %', (end_time - start_time);
END $$;

-- --------------------------------------------------------------------
-- CREATE INDEXES FOR ULTRA-FAST SERVER-SIDE FILTERING & KEYSET PAGINATION
-- --------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_factories_name_trgm ON factories USING gin (lower(name) gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_factories_address_trgm ON factories USING gin (lower(address) gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_factories_created_at_id ON factories (created_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS idx_factories_country_city_created_at_id ON factories (lower(country), lower(city), created_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS idx_factories_city_created_at_id ON factories (lower(city), created_at DESC, id DESC);

ANALYZE factories;
