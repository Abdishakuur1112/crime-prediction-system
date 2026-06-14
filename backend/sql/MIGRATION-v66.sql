-- ============================================================
-- MIGRATION v66 — Sync civilian_reports status from crime_reports
-- (Saxitaan kiisaskii hore ee la transfer/resolve gareeyay laakiin
--  civilian_reports-ka status-kooda lama cusboonaysiin)
-- Run gareey phpMyAdmin: crime_prediction_db → SQL tab
-- ============================================================

-- Transferred out (crime_reports.status = 'closed') → civilian sees "La wareejiyay"
UPDATE civilian_reports civ
JOIN crime_reports cr ON civ.crime_report_id = cr.id
SET civ.status = 'officer_closed',
    civ.resolved_at = COALESCE(civ.resolved_at, cr.resolved_at, NOW())
WHERE cr.status = 'closed'
  AND civ.status NOT IN ('officer_closed', 'resolved', 'rejected');

-- Resolved (crime_reports.status = 'resolved') → civilian sees "La xalliyay"
UPDATE civilian_reports civ
JOIN crime_reports cr ON civ.crime_report_id = cr.id
SET civ.status = 'resolved',
    civ.resolved_at = COALESCE(civ.resolved_at, cr.resolved_at, NOW())
WHERE cr.status = 'resolved'
  AND civ.status NOT IN ('resolved', 'rejected');
