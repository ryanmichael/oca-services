-- September 6, Miracle of the Archangel Michael at Colossae (comm "Commemoration
-- of the Miracle of the Archangel Michael at Colossae"): two St-Sergius rows
-- filed as Vespers Aposticha are scraper bleeds, not Aposticha stichera.
-- GL-011; drift:check "mixes a General-Menaion source with a day-specific
-- source" for this commemoration.
--
-- What was there (stichera, section aposticha, before this file):
--   order 0  oca-menaion T8 "Since thou, O leader of hosts…"   (John the Monk;
--            Glory… Both now…; right, and the only one ever rendered)
--   order 1  stSergius   T8 "O supreme commander of the heavenly hosts…"
--            <- the Archangel's TROPARION (Tone IV), stamped with the Tone VIII
--               of the Glory header above it
--   order 9  stSergius   T1 "Tempest-tossed on the abyss of transgressions…"
--            + "Standing at the foot of the Cross…" (group_role stavrotheotokion)
--            <- the COMPLINE Theotokion and Stavrotheotokion of the Martyr
--               Eudoxius' stichera, two hymns glued into one row
--
-- Evidence:
--   * St-Sergius Menaion 09-06 (https://st-sergius.org/services/Emenaion/09-06.pdf,
--     the URL scrape-menaion-stichera-stsergiusmenaion.js reads), AT VESPERS:
--       "On the Aposticha, the Stichera from the Oktoechos.
--        Glory ..., Both now ..., the composition of John the Monk, in Tone VIII:
--        O supreme commander, as general, champion and chief of the angels…"
--       "Troparion of the holy archangel, in Tone IV:
--        O supreme commander of the heavenly hosts, * we entreat thee…"
--     and, AT COMPLINE, after "Stichera of the holy martyr, in Tone I":
--       "Glory ..., Both now ..., Theotokion in Tone I: Tempest-tossed on the
--        abyss of transgressions…  Stavrotheotokion: Standing at the foot of the
--        Cross…"
--     So the day has NO Menaion Aposticha stichera of its own: only the
--     Glory/Both-now, which oca-menaion order 0 already holds (the OCA
--     translation of the same John the Monk hymn).
--   * reference/orders/2026-0906-order-services.txt, Vespers Aposticha:
--     "Resurrectional Stichera, Tone 5 / Glory… now and ever… Archangel, Tone 8".
--   * docs/choir-packets/2026-09-04/ocr/great-vespers-2026-09-05.txt p.9 prints
--     the same single Glory… now and ever… hymn, "(for Archangel Michael, by
--     John the Monk)".
--   * The troparion is sung from the troparia table, not from here.
--
-- Neither row was rendered: 09-05 Vespers, 09-06 Matins and Liturgy for
-- 2026-2029, base and st-john-damascus-tyler, contain neither text before this
-- file (the Aposticha takes Octoechos stichera + order 0). No parish override,
-- variant or corrections_log row references them.
--
-- Target shape: both rows deleted; the commemoration's stichera are all
-- oca-menaion (LIC 1-3 + Glory, Aposticha Glory). No text is added.
--
-- Guard: the DELETE must remove exactly 2 rows. A second application finds
-- none and aborts the whole file.
BEGIN;
CREATE TEMP TABLE _guard_0906_archangel (
  step TEXT NOT NULL, want INTEGER NOT NULL, got INTEGER NOT NULL,
  CHECK (got = want)
);

DELETE FROM stichera
 WHERE commemoration_id = (SELECT id FROM commemorations
                            WHERE month = 9 AND day = 6
                              AND title = 'Commemoration of the Miracle of the Archangel Michael at Colossae')
   AND section = 'aposticha'
   AND source = 'stSergius'
   AND (   ("order" = 1 AND tone = 8 AND text LIKE 'O supreme commander of the heavenly hosts, * we entreat thee%')
        OR ("order" = 9 AND tone = 1 AND text LIKE 'Tempest-tossed on the abyss of transgressions%'));
INSERT INTO _guard_0906_archangel VALUES ('troparion + compline theotokion bleeds deleted', 2, changes());

DROP TABLE _guard_0906_archangel;
COMMIT;
