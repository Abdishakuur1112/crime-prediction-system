-- ============================================================
-- MIGRATION v68 — Saxitaanka lifecycle status (civilian_reports)
-- "La wareejiyay" = KALIYA transfer dhab ah (crime_reports.status='closed').
-- assigned/dispatched/in_progress = socda (maaha transferred).
-- Run gareey phpMyAdmin: crime_prediction_db → SQL tab
-- ============================================================

-- 1) RESOLVED dhab ah → resolved (La xalliyay)
UPDATE civilian_reports civ
JOIN crime_reports cr ON civ.crime_report_id = cr.id
SET civ.status = 'resolved'
WHERE cr.status = 'resolved'
  AND civ.status NOT IN ('rejected');

-- 2) CLOSED (transfer dhab ah) → officer_closed (La wareejiyay)
UPDATE civilian_reports civ
JOIN crime_reports cr ON civ.crime_report_id = cr.id
SET civ.status = 'officer_closed'
WHERE cr.status = 'closed'
  AND civ.status NOT IN ('rejected');

-- 3) IN_PROGRESS (baaritaan socda) → investigating
UPDATE civilian_reports civ
JOIN crime_reports cr ON civ.crime_report_id = cr.id
SET civ.status = 'investigating'
WHERE cr.status = 'in_progress'
  AND civ.status NOT IN ('rejected', 'resolved', 'officer_closed');

-- 4) DISPATCHED (loo diray commander) → dispatched
UPDATE civilian_reports civ
JOIN crime_reports cr ON civ.crime_report_id = cr.id
SET civ.status = 'dispatched'
WHERE cr.status = 'dispatched'
  AND civ.status NOT IN ('rejected', 'resolved', 'officer_closed', 'investigating');

-- 5) Kiisaskii si khaldan loogu daray 'officer_closed' laakiin crime_report-kooda
--    weli waa open/dispatched/in_progress (transfer dhab ma ahan) → dib u saxid
UPDATE civilian_reports civ
JOIN crime_reports cr ON civ.crime_report_id = cr.id
SET civ.status = CASE
      WHEN cr.status = 'in_progress' THEN 'investigating'
      WHEN cr.status = 'dispatched' THEN 'dispatched'
      ELSE 'assigned'
    END
WHERE civ.status = 'officer_closed'
  AND cr.status NOT IN ('closed', 'resolved');
