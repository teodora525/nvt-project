-- ====================================================================
-- OnlyKicks - Seed Script for Comments (Req 3.3.2 & 3.5)
--   * 5 comments per sneaker (~2,500,000 comments for 500,000 sneakers)
--   * 1 showcase sneaker (newest #1) with threaded replies of depth 5
--   * 1 showcase sneaker (newest #2) with 1,000+ comments for pagination demo
-- ====================================================================

DO $$
DECLARE
    start_time timestamp;
    end_time timestamp;
    user_ids bigint[];
    admin_ids bigint[];
    u_count int;
    a_count int;
    depth5_sneaker_id bigint;
    thousand_sneaker_id bigint;
    c1_id bigint;
    c2_id bigint;
    c3_id bigint;
    c4_id bigint;
    c5_id bigint;
BEGIN
    start_time := clock_timestamp();
    RAISE NOTICE 'Starting comments seed (5 per sneaker + depth-5 thread + 1,000-comment sneaker)...';

    -- Sample real existing user & admin IDs so FK integrity is 100% preserved
    SELECT ARRAY(SELECT id FROM users WHERE role = 'ROLE_USER' AND active = true ORDER BY id LIMIT 200) INTO user_ids;
    SELECT ARRAY(SELECT id FROM users WHERE role = 'ROLE_ADMIN' AND active = true ORDER BY id LIMIT 10) INTO admin_ids;

    u_count := array_length(user_ids, 1);
    a_count := array_length(admin_ids, 1);

    IF u_count IS NULL OR u_count = 0 THEN
        RAISE EXCEPTION 'No active ROLE_USER accounts found. Run seed_users.sql first.';
    END IF;
    IF a_count IS NULL OR a_count = 0 THEN
        admin_ids := user_ids;
        a_count := u_count;
    END IF;

    -- ----------------------------------------------------------------
    -- A. 5 COMMENTS FOR EVERY SNEAKER (500,000 x 5 = 2,500,000 comments)
    -- ----------------------------------------------------------------
    RAISE NOTICE 'Inserting 5 comments per sneaker (~2,500,000 rows)...';
    INSERT INTO comments (sneaker_id, author_id, parent_id, root_id, depth, content, deleted, created_at, edited_at)
    SELECT
        s.id,
        CASE WHEN k = 5 AND (s.id % 10 = 0)
             THEN admin_ids[((s.id % a_count) + 1)]
             ELSE user_ids[(((s.id + k * 7) % u_count) + 1)]
        END,
        NULL,
        NULL,
        1,
        (ARRAY[
            'Odlične patike, jako udobne za celodnevno nošenje!',
            'Kvalitet izrade je vrhunski, broj je potpuno realan (true to size).',
            'Brza dostava i uživo izgledaju još bolje nego na slikama.',
            'Nosim ih već mesec dana i đon se uopšte nije izlizao, preporuka!',
            'Hvala na sjajnim utiscima! Redovno dopunjujemo sve veličine na lageru.'
        ])[k],
        false,
        NOW() - (((s.id % 50000) + k * 60) || ' seconds')::interval,
        CASE WHEN k = 2 AND (s.id % 25 = 0)
             THEN NOW() - (((s.id % 50000) + 30) || ' seconds')::interval
             ELSE NULL
        END
    FROM sneakers s
    CROSS JOIN generate_series(1, 5) AS k;

    -- Pick the two newest sneakers (first two cards in catalog) for live defense showcase
    SELECT id INTO depth5_sneaker_id FROM sneakers ORDER BY created_at DESC, id DESC LIMIT 1;
    SELECT id INTO thousand_sneaker_id FROM sneakers ORDER BY created_at DESC, id DESC OFFSET 1 LIMIT 1;

    -- ----------------------------------------------------------------
    -- B. SHOWCASE 1: THREADED REPLIES OF DEPTH 5 ON NEWEST SNEAKER #1
    -- ----------------------------------------------------------------
    IF depth5_sneaker_id IS NOT NULL THEN
        RAISE NOTICE 'Creating depth-5 threaded reply showcase on sneaker ID %...', depth5_sneaker_id;

        INSERT INTO comments (sneaker_id, author_id, parent_id, root_id, depth, content, deleted, created_at, edited_at)
        VALUES (
            depth5_sneaker_id, user_ids[1], NULL, NULL, 1,
            '[Nivo 1] Da li su ove patike udobne za duže šetnje i da li treba uzeti pola broja veće?',
            false, NOW() - interval '5 minutes', NULL
        ) RETURNING id INTO c1_id;

        INSERT INTO comments (sneaker_id, author_id, parent_id, root_id, depth, content, deleted, created_at, edited_at)
        VALUES (
            depth5_sneaker_id, admin_ids[1], c1_id, c1_id, 2,
            '[Nivo 2 - Admin] Model je true-to-size i ima dodatnu penu u đonu, slobodno uzmite svoj standardni EU broj!',
            false, NOW() - interval '4 minutes', NULL
        ) RETURNING id INTO c2_id;

        INSERT INTO comments (sneaker_id, author_id, parent_id, root_id, depth, content, deleted, created_at, edited_at)
        VALUES (
            depth5_sneaker_id, user_ids[2 % u_count + 1], c2_id, c1_id, 3,
            '[Nivo 3 - Izmenjeno] Potvrđujem! Uzeo sam svoj broj 43 i savršeno stoje od prvog dana.',
            false, NOW() - interval '3 minutes', NOW() - interval '2 minutes 30 seconds'
        ) RETURNING id INTO c3_id;

        INSERT INTO comments (sneaker_id, author_id, parent_id, root_id, depth, content, deleted, created_at, edited_at)
        VALUES (
            depth5_sneaker_id, user_ids[3 % u_count + 1], c3_id, c1_id, 4,
            '[Nivo 4] Super, a kako se ponašaju po kiši, da li lako propuštaju vodu?',
            false, NOW() - interval '2 minutes', NULL
        ) RETURNING id INTO c4_id;

        INSERT INTO comments (sneaker_id, author_id, parent_id, root_id, depth, content, deleted, created_at, edited_at)
        VALUES (
            depth5_sneaker_id, admin_ids[1], c4_id, c1_id, 5,
            '[Nivo 5 - Maksimalna dubina] Preporučujemo impregnacijski sprej pre kišnog perioda radi dugotrajnosti materijala.',
            false, NOW() - interval '1 minute', NULL
        ) RETURNING id INTO c5_id;
    END IF;

    -- ----------------------------------------------------------------
    -- C. SHOWCASE 2: 1,000+ COMMENTS ON NEWEST SNEAKER #2
    -- ----------------------------------------------------------------
    IF thousand_sneaker_id IS NOT NULL THEN
        RAISE NOTICE 'Creating 1,000+ comments showcase on sneaker ID %...', thousand_sneaker_id;

        -- 1,000 additional root comments (total 1,005 comments on this sneaker)
        INSERT INTO comments (sneaker_id, author_id, parent_id, root_id, depth, content, deleted, created_at, edited_at)
        SELECT
            thousand_sneaker_id,
            CASE WHEN i % 25 = 0
                 THEN admin_ids[((i % a_count) + 1)]
                 ELSE user_ids[((i % u_count) + 1)]
            END,
            NULL,
            NULL,
            1,
            'Demonstracioni komentar #' || i || ' — odlične patike za testiranje paginacije na 1000+ komentara!',
            false,
            NOW() - ((i * 5) || ' seconds')::interval,
            NULL
        FROM generate_series(1, 1000) AS i;
    END IF;

    end_time := clock_timestamp();
    RAISE NOTICE 'Comments seed completed successfully in %', (end_time - start_time);
END $$;

-- --------------------------------------------------------------------
-- CREATE INDEXES FOR ULTRA-FAST COMMENT PAGINATION & THREAD LOADING
-- --------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_comments_sneaker_roots
    ON comments (sneaker_id, created_at DESC, id DESC)
    WHERE parent_id IS NULL;

CREATE INDEX IF NOT EXISTS idx_comments_root_id
    ON comments (root_id, depth ASC, created_at DESC, id DESC)
    WHERE root_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_comments_parent_id
    ON comments (parent_id)
    WHERE parent_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_comments_sneaker_id
    ON comments (sneaker_id);

ANALYZE comments;
