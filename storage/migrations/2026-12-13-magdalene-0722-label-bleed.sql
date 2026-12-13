-- 7-22, comm 1469 (Myrrhbearer and Equal of the Apostles Mary Magdalene).
--
-- The St Sergius scrape gave this row the Translation of Hieromartyr Phocas'
-- label, "the hieromartyr", on hymns that are Mary Magdalene's own: her
-- Lord-I-Call Glory ("Mary Magdalene, thou wast the first to behold the
-- Resurrection…"), her Aposticha Glory ("As a disciple faithfully ministering
-- to Christ God… Mary Magdalene beheld Him…") and an Aposticha sticheron
-- ("The honorable Mary Magdalene followed after Christ…"). Only her first
-- sticheron, 8855, carried her own label ("the myrrh-bearer").
--
-- Harmless until de4e6e1 (2026-08-29): a bare descriptor now wins in a slot
-- holding two subjects when it names someone other than the slot's saint. This
-- slot does hold two (Phocas' three stichera sit on her row, orders 2–4), so
-- since then BOTH Glories on 7-21 eve print "the hieromartyr" over Mary
-- Magdalene's own doxastika. Surfaced by the nightly parish baseline,
-- issue #6 (2026-12-13), key 0722:magdalene.mari.mirhbearer:rank.
--
-- Target: the three rows take her label. 8863 ("As thou didst share in the ways
-- of the apostles * and didst occupy their throne") is the hieromartyr's and
-- keeps it; so do orders 2–4 of Lord I Call, which are Phocas'. The -1
-- Theotokion rows print as "Theotokion" whatever their label, so are left.
BEGIN;

UPDATE stichera SET label = 'the myrrh-bearer'
 WHERE id = 8859 AND commemoration_id = 1469 AND section = 'lordICall' AND "order" = 0
   AND label = 'the hieromartyr' AND text LIKE 'Mary Magdalene,%';

UPDATE stichera SET label = 'the myrrh-bearer'
 WHERE id = 8861 AND commemoration_id = 1469 AND section = 'aposticha' AND "order" = 0
   AND label = 'the hieromartyr' AND text LIKE 'As a disciple faithfully ministering%';

UPDATE stichera SET label = 'the myrrh-bearer'
 WHERE id = 8862 AND commemoration_id = 1469 AND section = 'aposticha' AND "order" = 1
   AND label = 'the hieromartyr' AND text LIKE 'The honorable Mary Magdalene%';

COMMIT;
