-- 09-06 Miracle of Archangel Michael at Colossae (comm 1823): one row held TWO Theotokia.
--
-- Wrong: stichera 9090 (stSergius, Tone 1, aposticha order 9) is a Theotokion
--   ("Tempest-tossed on the abyss...") and a Stavrotheotokion ("Standing at the
--   foot of the Cross...") in one 507-character row, each closing on its own
--   "**" mark. Not rendered 2026-2028.
-- Target: 9090 keeps the Theotokion; the Stavrotheotokion becomes order 10
--   (nothing sits above 9).
-- Splits at the text's own boundaries (a closing mark, then the next hymn's
-- incipit). No word is added, changed or dropped; only the joining space goes.
-- Class guard: drift.js validateSticheraFusedRows (npm run drift:check).

BEGIN;

-- The later stichera, cut from the fused row before it is trimmed.
INSERT INTO stichera (commemoration_id, section, "order", tone, label, text, source_date, source, group_role)
SELECT commemoration_id, section, 10, tone, label,
       substr(text, instr(text, '! Standing at the foot of the Cross') + 2),
       source_date, source, group_role
  FROM stichera
 WHERE id = 9090 AND commemoration_id = 1823 AND section = 'aposticha' AND "order" = 9
   AND text LIKE 'Tempest-tossed on the abyss of transgressions%'
   AND instr(text, '! Standing at the foot of the Cross') > 0;

UPDATE stichera SET text = substr(text, 1, instr(text, '! Standing at the foot of the Cross') + 0)
 WHERE id = 9090 AND commemoration_id = 1823 AND section = 'aposticha' AND "order" = 9
   AND text LIKE 'Tempest-tossed on the abyss of transgressions%'
   AND instr(text, '! Standing at the foot of the Cross') > 0;

COMMIT;
