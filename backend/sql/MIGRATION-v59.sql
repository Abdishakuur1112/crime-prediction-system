-- v59: 5-star civilian feedback
-- Run this in phpMyAdmin on the crime prediction database.

ALTER TABLE civilian_reports
  ADD COLUMN feedback_rating TINYINT NULL AFTER feedback_satisfied;
