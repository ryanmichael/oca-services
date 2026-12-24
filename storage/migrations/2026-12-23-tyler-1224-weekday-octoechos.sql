-- Daily Vespers on the Eve of the Nativity (12-24, sung the evening of 12-23),
-- St John of Damascus, Tyler: the choir sings the ordinary weekday service.
--
-- We rendered the Forefeast's own: 3 forefeast + 3 St Eugenia with the
-- forefeast doxastikon at Lord I Call, and the forefeast Aposticha. Sung
-- 2026-12-23 (Ryan, in church): the 3 weekday Octoechos stichera to the
-- Apostles + the 3 to Eugenia, the weekday Theotokion, and the Octoechos
-- Aposticha with its Theotokion; no Nativity stichera. That is the director's
-- sheet, docs/choir-packets/2026-12-17/pdf/daily-vespers-2026-12-23.pdf pp.2,
-- 4-6. Her correction email replaced only p.3 (the Holy Fathers) with Eugenia;
-- we had read the attached December 24.doc as replacing the whole set.
--
-- The base (every other parish) keeps the Forefeast's service, the OCA shape.
BEGIN;
INSERT OR REPLACE INTO parish_rubrics (parish_id, rubric_id, value)
  SELECT parish_id, 'vespersWeekdayOctoechosOn', '12-24'
    FROM parish_settings WHERE parish_id = 'st-john-damascus-tyler';
COMMIT;
