-- 09-06 Miracle of the Archangel Michael at Colossae (comm 1823): the second
-- half of the Compline bleed, split off 9090 after GL-011 was written (GL-011).
--
-- What was wrong: 2026-12-15-0906-archangel-aposticha-stsergius-bleeds.sql
-- deletes two St-Sergius scraper bleeds from the Archangel's Aposticha: the
-- Troparion (order 1) and row 9090 (order 9), which then held Martyr Eudoxius'
-- Compline Theotokion AND Stavrotheotokion fused in one row. On 2026-12-17,
-- 2026-12-17-fused-stichera-0906-michael-theotokia.sql split 9090: it keeps
-- "Tempest-tossed on the abyss…" and the Stavrotheotokion "Standing at the
-- foot of the Cross…" became a new row at order 10. GL-011's DELETE still
-- removes 9090, so its guard passed, but the order-10 half survived and
-- drift:check kept warning on comm 1823 (review 2026-12-17).
--
-- Evidence it is not the Archangel's: GL-011's finding. The St-Sergius
-- Menaion 09-06 (the scraper's own source) appoints "On the Aposticha, the
-- Stichera from the Oktoechos. Glory…, Both now…, John the Monk, Tone VIII";
-- reference/orders/2026-0906-order-services.txt and the 2026-09-04 choir
-- packet agree. The row never rendered (2026-2028, every service).
--
-- Target: comm 1823 holds only its oca-menaion rows (LIC 0-3, Aposticha 0).
-- Sorts after the fused-stichera split, which it relies on.
--
-- Guard: exactly 1 row; a second application finds none and aborts.
BEGIN;
CREATE TEMP TABLE _guard_gl011_stavrotheotokion (
  step TEXT NOT NULL, want INTEGER NOT NULL, got INTEGER NOT NULL,
  CHECK (got = want)
);

DELETE FROM stichera
 WHERE commemoration_id = (SELECT id FROM commemorations
                            WHERE month = 9 AND day = 6
                              AND title = 'Commemoration of the Miracle of the Archangel Michael at Colossae')
   AND section = 'aposticha'
   AND source = 'stSergius'
   AND "order" = 10
   AND tone = 1
   AND text LIKE 'Standing at the foot of the Cross * of thy Son and God,%';
INSERT INTO _guard_gl011_stavrotheotokion VALUES ('stavrotheotokion half of the 9090 bleed deleted', 1, changes());

DROP TABLE _guard_gl011_stavrotheotokion;
COMMIT;
