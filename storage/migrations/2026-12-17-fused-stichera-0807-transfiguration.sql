-- 08-07 Afterfeast of the Transfiguration / Dometius (comm 1573): one row held THREE stichera.
--
-- Wrong: stichera 8916 (stSergius, Tone 4, order 1) is the afterfeast's three
--   Tone 4 stichera in one 1399-character row. Daily Vespers on the eve
--   (2026-08-06, 2027, 2028) sang all three as ONE hymn on V. (3).
-- Evidence: Raphaela, August 7 (reference/raphaela/corpus/txt/August 07.txt),
--   "Lord I Call... Tone 4": "Before Your precious Cross and Passion..." /
--   "From all eternity You are God the Word..." / "Lord, born and made flesh
--   from the Virgin Cloud...". The OCA 08-06 text (reference/scrape/2025-08-06.docx)
--   has the first as its own sticheron.
-- Target: 8916 keeps the first; orders 2, 3 take the rest; Dometius's three move
--   2-4 -> 4-6.
-- Splits at the text's own boundaries (a closing mark, then the next hymn's
-- incipit). No word is added, changed or dropped; only the joining space goes.
-- Class guard: drift.js validateSticheraFusedRows (npm run drift:check).

BEGIN;

-- Later rows of this section move up, highest first (UNIQUE commemoration/section/order).
UPDATE stichera SET "order" = 6
 WHERE id = 8919 AND commemoration_id = 1573 AND section = 'lordICall' AND "order" = 4
   AND text LIKE 'Wholly arrayed in the armor of the Cross%';
UPDATE stichera SET "order" = 5
 WHERE id = 8918 AND commemoration_id = 1573 AND section = 'lordICall' AND "order" = 3
   AND text LIKE 'Thou didst offer thy whole life%';
UPDATE stichera SET "order" = 4
 WHERE id = 8917 AND commemoration_id = 1573 AND section = 'lordICall' AND "order" = 2
   AND text LIKE 'Having set aside all the enchantment%';

-- The later stichera, cut from the fused row before it is trimmed.
INSERT INTO stichera (commemoration_id, section, "order", tone, label, text, source_date, source, group_role)
SELECT commemoration_id, section, 2, tone, label,
       substr(text, instr(text, '!” O Word, Thou Word of God') + 3, instr(text, '. When Thy disciples stood before Thee') + 0 - (instr(text, '!” O Word, Thou Word of God') + 3) + 1),
       source_date, source, group_role
  FROM stichera
 WHERE id = 8916 AND commemoration_id = 1573 AND section = 'lordICall' AND "order" = 1
   AND text LIKE 'Before Thine honored Cross and suffering%'
   AND instr(text, '!” O Word, Thou Word of God') > 0 AND instr(text, '. When Thy disciples stood before Thee') > 0;

INSERT INTO stichera (commemoration_id, section, "order", tone, label, text, source_date, source, group_role)
SELECT commemoration_id, section, 3, tone, label,
       substr(text, instr(text, '. When Thy disciples stood before Thee') + 2),
       source_date, source, group_role
  FROM stichera
 WHERE id = 8916 AND commemoration_id = 1573 AND section = 'lordICall' AND "order" = 1
   AND text LIKE 'Before Thine honored Cross and suffering%'
   AND instr(text, '!” O Word, Thou Word of God') > 0 AND instr(text, '. When Thy disciples stood before Thee') > 0;

UPDATE stichera SET text = substr(text, 1, instr(text, '!” O Word, Thou Word of God') + 1)
 WHERE id = 8916 AND commemoration_id = 1573 AND section = 'lordICall' AND "order" = 1
   AND text LIKE 'Before Thine honored Cross and suffering%'
   AND instr(text, '!” O Word, Thou Word of God') > 0 AND instr(text, '. When Thy disciples stood before Thee') > 0;

COMMIT;
