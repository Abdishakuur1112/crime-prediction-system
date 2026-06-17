-- ============================================================
-- MIGRATION-v82-districts.sql
-- Cusboonaysii dagmooyinka → 20-ka dagmo ee saxda ah (Muqdisho)
-- ============================================================
-- TALO: Hubi inaad horey u ordisay MIGRATION-v82-reset.sql (data reset)
--       si aanay crime_reports/users dagmo cusub ka horjoogsan.
--       Haddii kale, foreign key error ayaa dhici kara.
-- ============================================================

-- 1. Jooji foreign key checks (si aan u beddelo districts)
SET FOREIGN_KEY_CHECKS = 0;

-- 2. Tirtir dagmooyinkii hore
TRUNCATE TABLE districts;

-- 3. Geli 20-ka dagmo (coordinates: Muqdisho real-ish)
INSERT INTO districts (name, center_latitude, center_longitude, population) VALUES
('Kaaraan',        2.0667000, 45.3333000, 165000),
('Howlwadaag',     2.0420000, 45.3270000, 120000),
('Xamar Jajab',    2.0306000, 45.3372000,  92000),
('Dharkeenley',    2.0125000, 45.2833000, 145000),
('Yaaqshiid',      2.0833000, 45.3500000, 175000),
('Dayniile',       2.0890000, 45.2670000, 210000),
('Heliwaa',        2.0950000, 45.3450000, 160000),
('Shibis',         2.0500000, 45.3500000,  75000),
('Shangaani',      2.0280000, 45.3380000,  45000),
('Boondheere',     2.0556000, 45.3389000,  88000),
('Wadajir',        2.0167000, 45.2667000, 220000),
('Warta Nabadda',  2.0720000, 45.3300000, 140000),
('Kaxda',          2.0300000, 45.2200000, 250000),
('Cabdicasiis',    2.0440000, 45.3450000,  52000),
('Daarusalaam',    2.1050000, 45.3050000, 130000),
('Waaberi',        2.0380000, 45.3150000, 110000),
('Xamar Weyne',    2.0339000, 45.3419000,  95000),
('Gubadley',       2.0600000, 45.2400000,  98000),
('Garasbaaley',    2.1200000, 45.2600000, 180000),
('Hodan',          2.0469000, 45.3182000, 185000);

-- 4. Dib u shid foreign key checks
SET FOREIGN_KEY_CHECKS = 1;

-- ============================================================
-- DHAMMAAD — 20 dagmo la geliyay
-- Hubi: SELECT COUNT(*) FROM districts;  → 20
-- ============================================================
