-- Troparia: two footnote digits standing apart from the word deleted.
--
-- oca.org's superscript footnote marks were scraped as plain digits. The
-- 2026-12-13 sweep (2026-12-13-troparia-footnote-digits-nativity.sql) took the
-- 94 glued to a word ("Dayspring2"); these two have a space before them, so
-- neither that sweep nor its contract (INV-9) saw them:
--   Ven. Xenophon and family, kontakion (comm 204, rows 37171 tt / 337 yy):
--     "Thou didst keep the commandments of the Master vigilantly, 1 together
--      with thy wife and children"
--   Bl. Nicholas (Salos) of Pskov, troparion (comm 435, rows 37518 tt / 724 yy):
--     "glorified citizen of the Heavenly Jerusalem, 1 / rejoicing with the Angels"
-- Both registers are fixed; rendering reads the tt rows. Contract INV-9b now
-- walls the shape: a digit standing alone between two words, not after
-- Tone/Psalm/Ode. These four were the only hits in either table.
--
-- Guards: each statement matches one row by id AND its exact current text and
-- must change exactly 1 row. A second application matches nothing and aborts.
-- No parish override (fixed-texts/variant-library _target.expect) pins either
-- text; the Raphaela layer pairs stichera only.
BEGIN;
CREATE TEMP TABLE _guard_trop_spaced_digits (
  step TEXT NOT NULL, want INTEGER NOT NULL, got INTEGER NOT NULL,
  CHECK (got = want)
);

UPDATE troparia SET text = '(Podoben: "Thou didst appear today...")
Thou didst keep the commandments of the Master vigilantly, together with thy wife and children,
and gladly distribute thy wealth to the poor, O blessed one.
Therefore, thou hast inherited divine joy.'
 WHERE id = 37171 AND text = '(Podoben: "Thou didst appear today...")
Thou didst keep the commandments of the Master vigilantly, 1 together with thy wife and children,
and gladly distribute thy wealth to the poor, O blessed one.
Therefore, thou hast inherited divine joy.';
INSERT INTO _guard_trop_spaced_digits VALUES ('row 37171', 1, changes());

UPDATE troparia SET text = '(Podoben: "You appeared today...")
You kept the commandments of the Master vigilantly, together with your wife and children,
and gladly distributed your wealth to the poor, O blessed one.
Therefore, you have inherited divine joy.'
 WHERE id = 337 AND text = '(Podoben: "You appeared today...")
You kept the commandments of the Master vigilantly, 1 together with your wife and children,
and gladly distributed your wealth to the poor, O blessed one.
Therefore, you have inherited divine joy.';
INSERT INTO _guard_trop_spaced_digits VALUES ('row 337', 1, changes());

UPDATE troparia SET text = 'According to the flesh, the Holy Fool was a Slav from the land of Pskov;
yet by feigning foolishness, he was shown as a glorified citizen of the Heavenly Jerusalem,
rejoicing with the Angels;
he was named for the myrrh-streaming Hierarch Nicholas,
with whom he always prays to Christ God to grant us great mercy.'
 WHERE id = 37518 AND text = 'According to the flesh, the Holy Fool was a Slav from the land of Pskov;
yet by feigning foolishness, he was shown as a glorified citizen of the Heavenly Jerusalem, 1
rejoicing with the Angels;
he was named for the myrrh-streaming Hierarch Nicholas,
with whom he always prays to Christ God to grant us great mercy.';
INSERT INTO _guard_trop_spaced_digits VALUES ('row 37518', 1, changes());

UPDATE troparia SET text = 'According to the flesh, the Holy Fool was a Slav from the land of Pskov;
yet by feigning foolishness, he was shown as a glorified citizen of the Heavenly Jerusalem,
rejoicing with the Angels;
he was named for the myrrh-streaming Hierarch Nicholas,
with whom he always prays to Christ God to grant us great mercy.'
 WHERE id = 724 AND text = 'According to the flesh, the Holy Fool was a Slav from the land of Pskov;
yet by feigning foolishness, he was shown as a glorified citizen of the Heavenly Jerusalem, 1
rejoicing with the Angels;
he was named for the myrrh-streaming Hierarch Nicholas,
with whom he always prays to Christ God to grant us great mercy.';
INSERT INTO _guard_trop_spaced_digits VALUES ('row 724', 1, changes());

DROP TABLE _guard_trop_spaced_digits;
COMMIT;
