-- Thee/thy text: grammar the yy->tt conversion left behind. 712 rows.
--
-- WHAT WAS WRONG. Rows with source 'algorithmic-yy2tt' (troparia) and
-- 'raphaela' (stichera) are machine conversions of modern-language texts
-- into thee/thy. The converter mapped every "you" to "thou" and changed only
-- the verb next to it, so the stored thee/thy text — and the modern text
-- applyYouYour derives from it — read:
--   1. objective "thou" (should be "thee"): "Knowing Thou, we sing Thy
--      praises" (Theophany kontakion, 9 days), "to see Thou, the King",
--      "making thou a vessel", "we have thou as our only hope" (x15);
--   2. a bare verb after "thou": "for thou always protect", "thou drive away",
--      "thou pour forth", "thou slew", "thou blamelessly followed";
--   3. the second of two verbs left behind: "for thou didst take up the Cross
--      and followed Christ" (x50), "Thou shinest forth and enlighten". The
--      second verb takes the bare form OCA uses ("didst take up the Cross and
--      follow Christ"); where it is as often a noun (struggle, offer, love,
--      fight, cast…) it is spelled "and didst struggle", because applyYouYour
--      only puts a listed verb into the past (server-lib/assemble/pronouns.js);
--   4. aux/pronoun mismatches: "Why have Thou ... come", "But Thee bear Him",
--      "Holy, Holy, Holy, are Thou", "When Thou, O Lord were baptized",
--      "thou who have not travailed", "with love thee didst gather";
--   5. mangled stems after "didst": aspir, combin, impal, persever, presid,
--      repuls, urg; blesse, confesse, possesse, suppresse, crosse, passe;
--      cloth (clothe); four OCA rows with "didst" + a past form ("didst
--      commanded", "endured", "received", "struggled"); and one St Sergius
--      row, "for which thou was deemed worthy".
--
-- THE FIX. Where OCA's own thee/thy text exists it is used verbatim
-- ("//" and the "^" footnote mark dropped; source becomes 'oca-menaion'):
--   Theophany kontakion 1-6..1-14 (9 rows)  reference/scrape/2024-01-07.docx
--   Seraphim of Sarov kontakion 1-2, 7-19    2024-01-02.docx, 2024-07-19.docx
--   Isidore of Pelusium kontakion 2-4        2024-02-04.docx
--   Vladimir troparion 7-15                  2024-07-15.docx
--   Apostle Matthew troparion 11-16          2024-11-16.docx
--   Juliana kontakion 12-21                  2024-12-21.docx
--   Transfiguration kontakion (8 rows, "behold Thee didst crucify")
--                                            2025-08-06.docx
-- Every other row changes grammar only, by rule, and every change was read:
-- object "thou" -> "thee"; "thou" + base verb -> -est ("protectest",
-- "drivest", "pourest", "criest"); "thou" + past -> "didst" + base
-- ("didst slay", "didst blamelessly follow"); a coordinated verb follows its
-- governor ("didst take up the Cross and follow"); "hast/art/wast/didst/dost"
-- for have/are/were/did/do. No wording is authored.
--
-- LEFT ALONE, for a ruling: 13 rows that address SEVERAL saints and that the
-- converter made singular ("Thou didst lay down thy souls", "O wise ones ...
-- thou didst"). Whether plural address is "you" or "ye" in the thee/thy
-- register is the open plural-"thou" question, so they are listed in
-- test/contracts/text-well-formedness.test.js, not repaired here.
--
-- Not pinned: no fixed-texts/variant-library _target.expect sha256 matches
-- any changed row (raw or splitPodoben'd). The Raphaela parish layer pairs
-- 113 of the changed stichera by sha256, so it goes stale: db-merge in the
-- services lane rebuilds variable-sources/parish-texts/raphaela-menaion.json.
--
-- Guards: each edit is a replace() of a fragment found exactly once, on a row
-- matched by id AND its current length AND every fragment; each must change
-- exactly 1 row and leave the row at its expected new length. A second
-- application matches nothing and aborts.
BEGIN;
CREATE TEMP TABLE _guard_tt_grammar (
  step TEXT NOT NULL, want INTEGER NOT NULL, got INTEGER NOT NULL,
  CHECK (got = want)
);

-- stichera 5416 [oca-menaion] stem: \bdidst commanded\b
UPDATE stichera SET text = replace(text, 'commanded', 'command')
 WHERE id = 5416 AND length(text) = 460 AND instr(text, 'commanded') > 0;
INSERT INTO _guard_tt_grammar VALUES ('stichera 5416', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'stichera 5416 after', 1, count(*) FROM stichera WHERE id = 5416 AND length(text) = 458;
-- stichera 5818 [oca-menaion] stem: \bdidst endured\b
UPDATE stichera SET text = replace(text, ' endured ', ' endure ')
 WHERE id = 5818 AND length(text) = 364 AND instr(text, ' endured ') > 0;
INSERT INTO _guard_tt_grammar VALUES ('stichera 5818', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'stichera 5818 after', 1, count(*) FROM stichera WHERE id = 5818 AND length(text) = 363;
-- stichera 5820 [oca-menaion] stem: \bdidst received\b
UPDATE stichera SET text = replace(text, 'received', 'receive')
 WHERE id = 5820 AND length(text) = 325 AND instr(text, 'received') > 0;
INSERT INTO _guard_tt_grammar VALUES ('stichera 5820', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'stichera 5820 after', 1, count(*) FROM stichera WHERE id = 5820 AND length(text) = 324;
-- stichera 6886 [oca-menaion] stem: \bdidst struggled\b
UPDATE stichera SET text = replace(text, 'struggled', 'struggle')
 WHERE id = 6886 AND length(text) = 476 AND instr(text, 'struggled') > 0;
INSERT INTO _guard_tt_grammar VALUES ('stichera 6886', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'stichera 6886 after', 1, count(*) FROM stichera WHERE id = 6886 AND length(text) = 475;
-- stichera 8250 [raphaela] object: Seeing Thou; inverted-aux: have Thou; object: baptize Thou; manual: But Thee bear Him in Thyself
UPDATE stichera SET text = replace(replace(replace(replace(replace(text, 'Seeing Thou, Christ', 'Seeing Thee, Christ'), 'Why have Thou,', 'Why hast Thou,'), 'baptize Thou?
Of', 'baptize Thee?
Of'), 'Thee bear', 'Thou bearest'), 'Thee know', 'Thou knowest')
 WHERE id = 8250 AND length(text) = 420 AND instr(text, 'Seeing Thou, Christ') > 0 AND instr(text, 'Why have Thou,') > 0 AND instr(text, 'baptize Thou?
Of') > 0 AND instr(text, 'Thee bear') > 0 AND instr(text, 'Thee know') > 0;
INSERT INTO _guard_tt_grammar VALUES ('stichera 8250', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'stichera 8250 after', 1, count(*) FROM stichera WHERE id = 8250 AND length(text) = 426;
-- stichera 8259 [raphaela] object: touch Thou
UPDATE stichera SET text = replace(text, 'touch Thou; yet', 'touch Thee; yet')
 WHERE id = 8259 AND length(text) = 205 AND instr(text, 'touch Thou; yet') > 0;
INSERT INTO _guard_tt_grammar VALUES ('stichera 8259', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'stichera 8259 after', 1, count(*) FROM stichera WHERE id = 8259 AND length(text) = 205;
-- stichera 8282 [raphaela] present: thou delight; coord-past: and became; coord-past: and perfected
UPDATE stichera SET text = replace(replace(replace(text, ' became ', ' become '), 'perfected', 'perfect'), ' delight ', ' delightest ')
 WHERE id = 8282 AND length(text) = 310 AND instr(text, ' became ') > 0 AND instr(text, 'perfected') > 0 AND instr(text, ' delight ') > 0;
INSERT INTO _guard_tt_grammar VALUES ('stichera 8282', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'stichera 8282 after', 1, count(*) FROM stichera WHERE id = 8282 AND length(text) = 311;
-- stichera 8285 [raphaela] past-ed: thou followed; coord-past: and reached
UPDATE stichera SET text = replace(replace(text, ' reached ', ' reach '), 'blamelessly followed!', 'didst blamelessly follow!')
 WHERE id = 8285 AND length(text) = 332 AND instr(text, ' reached ') > 0 AND instr(text, 'blamelessly followed!') > 0;
INSERT INTO _guard_tt_grammar VALUES ('stichera 8285', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'stichera 8285 after', 1, count(*) FROM stichera WHERE id = 8285 AND length(text) = 334;
-- stichera 8291 [raphaela] stem: \bdidst (\w+ly )?confesse\b
UPDATE stichera SET text = replace(text, 'confesse', 'confess')
 WHERE id = 8291 AND length(text) = 611 AND instr(text, 'confesse') > 0;
INSERT INTO _guard_tt_grammar VALUES ('stichera 8291', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'stichera 8291 after', 1, count(*) FROM stichera WHERE id = 8291 AND length(text) = 610;
-- stichera 8301 [raphaela] object: found thou
UPDATE stichera SET text = replace(text, 'found thou to', 'found thee to')
 WHERE id = 8301 AND length(text) = 442 AND instr(text, 'found thou to') > 0;
INSERT INTO _guard_tt_grammar VALUES ('stichera 8301', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'stichera 8301 after', 1, count(*) FROM stichera WHERE id = 8301 AND length(text) = 442;
-- stichera 8304 [raphaela] object: confess thou
UPDATE stichera SET text = replace(text, 'confess thou in', 'confess thee in')
 WHERE id = 8304 AND length(text) = 493 AND instr(text, 'confess thou in') > 0;
INSERT INTO _guard_tt_grammar VALUES ('stichera 8304', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'stichera 8304 after', 1, count(*) FROM stichera WHERE id = 8304 AND length(text) = 493;
-- stichera 8305 [raphaela] present: thou make; coord-present: and enjoy
UPDATE stichera SET text = replace(replace(text, 'thou make thy', 'thou makest thy'), 'and enjoy the', 'and enjoyest the')
 WHERE id = 8305 AND length(text) = 466 AND instr(text, 'thou make thy') > 0 AND instr(text, 'and enjoy the') > 0;
INSERT INTO _guard_tt_grammar VALUES ('stichera 8305', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'stichera 8305 after', 1, count(*) FROM stichera WHERE id = 8305 AND length(text) = 471;
-- stichera 8307 [raphaela] present: Thou share
UPDATE stichera SET text = replace(text, 'Thou share in', 'Thou sharest in')
 WHERE id = 8307 AND length(text) = 462 AND instr(text, 'Thou share in') > 0;
INSERT INTO _guard_tt_grammar VALUES ('stichera 8307', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'stichera 8307 after', 1, count(*) FROM stichera WHERE id = 8307 AND length(text) = 464;
-- stichera 8313 [raphaela] present: Thou bear
UPDATE stichera SET text = replace(text, 'Thou bear in', 'Thou bearest in')
 WHERE id = 8313 AND length(text) = 277 AND instr(text, 'Thou bear in') > 0;
INSERT INTO _guard_tt_grammar VALUES ('stichera 8313', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'stichera 8313 after', 1, count(*) FROM stichera WHERE id = 8313 AND length(text) = 280;
-- stichera 8316 [raphaela] coord-past: and preserved
UPDATE stichera SET text = replace(text, 'preserved', 'preserve')
 WHERE id = 8316 AND length(text) = 447 AND instr(text, 'preserved') > 0;
INSERT INTO _guard_tt_grammar VALUES ('stichera 8316', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'stichera 8316 after', 1, count(*) FROM stichera WHERE id = 8316 AND length(text) = 446;
-- stichera 8324 [raphaela] past-ed: thou walked
UPDATE stichera SET text = replace(text, 'rightly walked', 'didst rightly walk')
 WHERE id = 8324 AND length(text) = 254 AND instr(text, 'rightly walked') > 0;
INSERT INTO _guard_tt_grammar VALUES ('stichera 8324', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'stichera 8324 after', 1, count(*) FROM stichera WHERE id = 8324 AND length(text) = 258;
-- stichera 8326 [raphaela] present: Thou pray
UPDATE stichera SET text = replace(text, 'ever pray to', 'ever prayest to')
 WHERE id = 8326 AND length(text) = 228 AND instr(text, 'ever pray to') > 0;
INSERT INTO _guard_tt_grammar VALUES ('stichera 8326', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'stichera 8326 after', 1, count(*) FROM stichera WHERE id = 8326 AND length(text) = 231;
-- stichera 8329 [raphaela] past-ed: Thou blossomed; coord-past-didst: and delighted
UPDATE stichera SET text = replace(replace(text, 'delighted', 'didst delight'), 'thyself blossomed', 'didst thyself blossom')
 WHERE id = 8329 AND length(text) = 271 AND instr(text, 'delighted') > 0 AND instr(text, 'thyself blossomed') > 0;
INSERT INTO _guard_tt_grammar VALUES ('stichera 8329', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'stichera 8329 after', 1, count(*) FROM stichera WHERE id = 8329 AND length(text) = 279;
-- stichera 8331 [raphaela] object: revealing thou
UPDATE stichera SET text = replace(text, 'revealing thou spiritually', 'revealing thee spiritually')
 WHERE id = 8331 AND length(text) = 254 AND instr(text, 'revealing thou spiritually') > 0;
INSERT INTO _guard_tt_grammar VALUES ('stichera 8331', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'stichera 8331 after', 1, count(*) FROM stichera WHERE id = 8331 AND length(text) = 254;
-- stichera 8335 [raphaela] coord-past: and sought
UPDATE stichera SET text = replace(text, ' sought ', ' seek ')
 WHERE id = 8335 AND length(text) = 402 AND instr(text, ' sought ') > 0;
INSERT INTO _guard_tt_grammar VALUES ('stichera 8335', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'stichera 8335 after', 1, count(*) FROM stichera WHERE id = 8335 AND length(text) = 400;
-- stichera 8337 [raphaela] coord-past: and appeared
UPDATE stichera SET text = replace(text, 'appeared', 'appear')
 WHERE id = 8337 AND length(text) = 318 AND instr(text, 'appeared') > 0;
INSERT INTO _guard_tt_grammar VALUES ('stichera 8337', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'stichera 8337 after', 1, count(*) FROM stichera WHERE id = 8337 AND length(text) = 316;
-- stichera 8343 [raphaela] object: take thou; object: send thou; stem: \bdidst (\w+ly )?urg\b
UPDATE stichera SET text = replace(replace(replace(text, 'didst urg the', 'didst urge the'), 'take thou from', 'take thee from'), 'send thou to', 'send thee to')
 WHERE id = 8343 AND length(text) = 507 AND instr(text, 'didst urg the') > 0 AND instr(text, 'take thou from') > 0 AND instr(text, 'send thou to') > 0;
INSERT INTO _guard_tt_grammar VALUES ('stichera 8343', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'stichera 8343 after', 1, count(*) FROM stichera WHERE id = 8343 AND length(text) = 508;
-- stichera 8345 [raphaela] present: Thou illumine
UPDATE stichera SET text = replace(text, 'illumine', 'illuminest')
 WHERE id = 8345 AND length(text) = 212 AND instr(text, 'illumine') > 0;
INSERT INTO _guard_tt_grammar VALUES ('stichera 8345', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'stichera 8345 after', 1, count(*) FROM stichera WHERE id = 8345 AND length(text) = 214;
-- stichera 8412 [raphaela] stem: \bdidst (\w+ly )?possesse\b
UPDATE stichera SET text = replace(text, 'possesse', 'possess')
 WHERE id = 8412 AND length(text) = 322 AND instr(text, 'possesse') > 0;
INSERT INTO _guard_tt_grammar VALUES ('stichera 8412', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'stichera 8412 after', 1, count(*) FROM stichera WHERE id = 8412 AND length(text) = 321;
-- stichera 8414 [raphaela] present: Thou behold
UPDATE stichera SET text = replace(text, ' behold ', ' beholdest ')
 WHERE id = 8414 AND length(text) = 276 AND instr(text, ' behold ') > 0;
INSERT INTO _guard_tt_grammar VALUES ('stichera 8414', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'stichera 8414 after', 1, count(*) FROM stichera WHERE id = 8414 AND length(text) = 279;
-- stichera 8428 [raphaela] object: making thou
UPDATE stichera SET text = replace(text, 'making thou a', 'making thee a')
 WHERE id = 8428 AND length(text) = 303 AND instr(text, 'making thou a') > 0;
INSERT INTO _guard_tt_grammar VALUES ('stichera 8428', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'stichera 8428 after', 1, count(*) FROM stichera WHERE id = 8428 AND length(text) = 303;
-- stichera 8435 [raphaela] past: Thou lit
UPDATE stichera SET text = replace(text, 'Thou lit a', 'Thou didst light a')
 WHERE id = 8435 AND length(text) = 366 AND instr(text, 'Thou lit a') > 0;
INSERT INTO _guard_tt_grammar VALUES ('stichera 8435', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'stichera 8435 after', 1, count(*) FROM stichera WHERE id = 8435 AND length(text) = 374;
-- stichera 8449 [raphaela] stem: \bdidst (\w+ly )?possesse\b
UPDATE stichera SET text = replace(text, 'possesse', 'possess')
 WHERE id = 8449 AND length(text) = 303 AND instr(text, 'possesse') > 0;
INSERT INTO _guard_tt_grammar VALUES ('stichera 8449', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'stichera 8449 after', 1, count(*) FROM stichera WHERE id = 8449 AND length(text) = 302;
-- stichera 8455 [raphaela] past: Thou laid
UPDATE stichera SET text = replace(text, 'Thou laid low', 'Thou didst lay low')
 WHERE id = 8455 AND length(text) = 420 AND instr(text, 'Thou laid low') > 0;
INSERT INTO _guard_tt_grammar VALUES ('stichera 8455', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'stichera 8455 after', 1, count(*) FROM stichera WHERE id = 8455 AND length(text) = 425;
-- stichera 8458 [raphaela] stem: \bdidst (\w+ly )?cloth\b
UPDATE stichera SET text = replace(text, 'didst cloth yourselves', 'didst clothe yourselves')
 WHERE id = 8458 AND length(text) = 389 AND instr(text, 'didst cloth yourselves') > 0;
INSERT INTO _guard_tt_grammar VALUES ('stichera 8458', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'stichera 8458 after', 1, count(*) FROM stichera WHERE id = 8458 AND length(text) = 390;
-- stichera 8475 [raphaela] past-ed: Thou expounded
UPDATE stichera SET text = replace(text, 'clearly expounded', 'didst clearly expound')
 WHERE id = 8475 AND length(text) = 264 AND instr(text, 'clearly expounded') > 0;
INSERT INTO _guard_tt_grammar VALUES ('stichera 8475', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'stichera 8475 after', 1, count(*) FROM stichera WHERE id = 8475 AND length(text) = 268;
-- stichera 8476 [raphaela] past: Thou taught
UPDATE stichera SET text = replace(text, 'wisely taught', 'didst wisely teach')
 WHERE id = 8476 AND length(text) = 337 AND instr(text, 'wisely taught') > 0;
INSERT INTO _guard_tt_grammar VALUES ('stichera 8476', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'stichera 8476 after', 1, count(*) FROM stichera WHERE id = 8476 AND length(text) = 342;
-- stichera 8498 [raphaela] present: thou minister; present: thou live; present: thou teach
UPDATE stichera SET text = replace(replace(replace(text, 'minister', 'ministerest'), 'thou live as', 'thou livest as'), 'thou teach mortals', 'thou teachest mortals')
 WHERE id = 8498 AND length(text) = 243 AND instr(text, 'minister') > 0 AND instr(text, 'thou live as') > 0 AND instr(text, 'thou teach mortals') > 0;
INSERT INTO _guard_tt_grammar VALUES ('stichera 8498', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'stichera 8498 after', 1, count(*) FROM stichera WHERE id = 8498 AND length(text) = 251;
-- stichera 8499 [raphaela] present: thou dispel; stem: \bdidst (\w+ly )?passe\b
UPDATE stichera SET text = replace(replace(text, 'didst passe over', 'didst pass over'), ' dispel ', ' dispellest ')
 WHERE id = 8499 AND length(text) = 234 AND instr(text, 'didst passe over') > 0 AND instr(text, ' dispel ') > 0;
INSERT INTO _guard_tt_grammar VALUES ('stichera 8499', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'stichera 8499 after', 1, count(*) FROM stichera WHERE id = 8499 AND length(text) = 237;
-- stichera 8519 [raphaela] present: thou pray
UPDATE stichera SET text = replace(text, 'ever pray for', 'ever prayest for')
 WHERE id = 8519 AND length(text) = 332 AND instr(text, 'ever pray for') > 0;
INSERT INTO _guard_tt_grammar VALUES ('stichera 8519', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'stichera 8519 after', 1, count(*) FROM stichera WHERE id = 8519 AND length(text) = 335;
-- stichera 8526 [raphaela] past-ed: Thou received; coord-aux: and were
UPDATE stichera SET text = replace(replace(text, 'fittingly received', 'didst fittingly receive'), 'and were a', 'and wast a')
 WHERE id = 8526 AND length(text) = 324 AND instr(text, 'fittingly received') > 0 AND instr(text, 'and were a') > 0;
INSERT INTO _guard_tt_grammar VALUES ('stichera 8526', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'stichera 8526 after', 1, count(*) FROM stichera WHERE id = 8526 AND length(text) = 329;
-- stichera 8528 [raphaela] past: thou foretold; coord-past: and entrusted; stem: \bdidst (\w+ly )?crosse\b
UPDATE stichera SET text = replace(replace(replace(text, 'foretold.', 'didst foretell.'), ' crosse ', ' cross '), 'entrusted', 'entrust')
 WHERE id = 8528 AND length(text) = 336 AND instr(text, 'foretold.') > 0 AND instr(text, ' crosse ') > 0 AND instr(text, 'entrusted') > 0;
INSERT INTO _guard_tt_grammar VALUES ('stichera 8528', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'stichera 8528 after', 1, count(*) FROM stichera WHERE id = 8528 AND length(text) = 339;
-- stichera 8545 [raphaela] manual: most wealthy Athanasius, preached Christ
UPDATE stichera SET text = replace(text, 'preached', 'didst preach')
 WHERE id = 8545 AND length(text) = 425 AND instr(text, 'preached') > 0;
INSERT INTO _guard_tt_grammar VALUES ('stichera 8545', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'stichera 8545 after', 1, count(*) FROM stichera WHERE id = 8545 AND length(text) = 429;
-- stichera 8546 [raphaela] past-ed: thou endured; past-ed: Thou proclaimed; object: showing thou
UPDATE stichera SET text = replace(replace(replace(text, 'patiently endured', 'didst patiently endure'), 'clearly proclaimed', 'didst clearly proclaim'), 'showing thou to', 'showing thee to')
 WHERE id = 8546 AND length(text) = 460 AND instr(text, 'patiently endured') > 0 AND instr(text, 'clearly proclaimed') > 0 AND instr(text, 'showing thou to') > 0;
INSERT INTO _guard_tt_grammar VALUES ('stichera 8546', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'stichera 8546 after', 1, count(*) FROM stichera WHERE id = 8546 AND length(text) = 469;
-- stichera 8555 [raphaela] coord-past: and finished
UPDATE stichera SET text = replace(text, 'finished', 'finish')
 WHERE id = 8555 AND length(text) = 289 AND instr(text, 'finished') > 0;
INSERT INTO _guard_tt_grammar VALUES ('stichera 8555', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'stichera 8555 after', 1, count(*) FROM stichera WHERE id = 8555 AND length(text) = 287;
-- stichera 8569 [raphaela] past-ed: thou imitated; coord-copula: and obtained
UPDATE stichera SET text = replace(replace(text, 'zealously imitated', 'didst zealously imitate'), 'obtained', 'didst obtain')
 WHERE id = 8569 AND length(text) = 418 AND instr(text, 'zealously imitated') > 0 AND instr(text, 'obtained') > 0;
INSERT INTO _guard_tt_grammar VALUES ('stichera 8569', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'stichera 8569 after', 1, count(*) FROM stichera WHERE id = 8569 AND length(text) = 427;
-- stichera 8571 [raphaela] past-ed: thou desired
UPDATE stichera SET text = replace(text, 'fervently desired!', 'didst fervently desire!')
 WHERE id = 8571 AND length(text) = 268 AND instr(text, 'fervently desired!') > 0;
INSERT INTO _guard_tt_grammar VALUES ('stichera 8571', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'stichera 8571 after', 1, count(*) FROM stichera WHERE id = 8571 AND length(text) = 273;
-- stichera 8572 [raphaela] present: thou contemplate
UPDATE stichera SET text = replace(text, 'contemplate', 'contemplatest')
 WHERE id = 8572 AND length(text) = 307 AND instr(text, 'contemplate') > 0;
INSERT INTO _guard_tt_grammar VALUES ('stichera 8572', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'stichera 8572 after', 1, count(*) FROM stichera WHERE id = 8572 AND length(text) = 309;
-- stichera 8598 [raphaela] past-ed: Thou strengthened; coord-past: and reviled
UPDATE stichera SET text = replace(replace(text, ' reviled ', ' revile '), 'openly strengthened', 'didst openly strengthen')
 WHERE id = 8598 AND length(text) = 312 AND instr(text, ' reviled ') > 0 AND instr(text, 'openly strengthened') > 0;
INSERT INTO _guard_tt_grammar VALUES ('stichera 8598', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'stichera 8598 after', 1, count(*) FROM stichera WHERE id = 8598 AND length(text) = 315;
-- stichera 8605 [raphaela] present: thou chant
UPDATE stichera SET text = replace(text, 'thou chant divine', 'thou chantest divine')
 WHERE id = 8605 AND length(text) = 310 AND instr(text, 'thou chant divine') > 0;
INSERT INTO _guard_tt_grammar VALUES ('stichera 8605', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'stichera 8605 after', 1, count(*) FROM stichera WHERE id = 8605 AND length(text) = 313;
-- stichera 8606 [raphaela] past: thou trod
UPDATE stichera SET text = replace(text, 'thou trod the', 'thou didst tread the')
 WHERE id = 8606 AND length(text) = 309 AND instr(text, 'thou trod the') > 0;
INSERT INTO _guard_tt_grammar VALUES ('stichera 8606', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'stichera 8606 after', 1, count(*) FROM stichera WHERE id = 8606 AND length(text) = 316;
-- stichera 8607 [raphaela] past-ed: thou struggled
UPDATE stichera SET text = replace(text, 'lawfully struggled.', 'didst lawfully struggle.')
 WHERE id = 8607 AND length(text) = 334 AND instr(text, 'lawfully struggled.') > 0;
INSERT INTO _guard_tt_grammar VALUES ('stichera 8607', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'stichera 8607 after', 1, count(*) FROM stichera WHERE id = 8607 AND length(text) = 339;
-- stichera 8614 [raphaela] present: thou behold
UPDATE stichera SET text = replace(text, ' behold ', ' beholdest ')
 WHERE id = 8614 AND length(text) = 350 AND instr(text, ' behold ') > 0;
INSERT INTO _guard_tt_grammar VALUES ('stichera 8614', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'stichera 8614 after', 1, count(*) FROM stichera WHERE id = 8614 AND length(text) = 353;
-- stichera 8615 [raphaela] past-ed: thou quenched
UPDATE stichera SET text = replace(text, 'divinely quenched', 'didst divinely quench')
 WHERE id = 8615 AND length(text) = 359 AND instr(text, 'divinely quenched') > 0;
INSERT INTO _guard_tt_grammar VALUES ('stichera 8615', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'stichera 8615 after', 1, count(*) FROM stichera WHERE id = 8615 AND length(text) = 363;
-- stichera 8622 [raphaela] past: thou became
UPDATE stichera SET text = replace(text, 'openly became', 'didst openly become')
 WHERE id = 8622 AND length(text) = 279 AND instr(text, 'openly became') > 0;
INSERT INTO _guard_tt_grammar VALUES ('stichera 8622', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'stichera 8622 after', 1, count(*) FROM stichera WHERE id = 8622 AND length(text) = 285;
-- stichera 8623 [raphaela] coord-past: and drew
UPDATE stichera SET text = replace(text, 'and drew near', 'and draw near')
 WHERE id = 8623 AND length(text) = 291 AND instr(text, 'and drew near') > 0;
INSERT INTO _guard_tt_grammar VALUES ('stichera 8623', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'stichera 8623 after', 1, count(*) FROM stichera WHERE id = 8623 AND length(text) = 291;
-- stichera 8642 [raphaela] past-ed: thou entered
UPDATE stichera SET text = replace(text, 'joyfully entered', 'didst joyfully enter')
 WHERE id = 8642 AND length(text) = 239 AND instr(text, 'joyfully entered') > 0;
INSERT INTO _guard_tt_grammar VALUES ('stichera 8642', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'stichera 8642 after', 1, count(*) FROM stichera WHERE id = 8642 AND length(text) = 243;
-- stichera 8663 [stSergius] manual: for which thou was deemed
UPDATE stichera SET text = replace(text, 'thou was deemed', 'thou wast deemed')
 WHERE id = 8663 AND length(text) = 840 AND instr(text, 'thou was deemed') > 0;
INSERT INTO _guard_tt_grammar VALUES ('stichera 8663', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'stichera 8663 after', 1, count(*) FROM stichera WHERE id = 8663 AND length(text) = 841;
-- stichera 8668 [raphaela] present: Thou sweeten; coord-present: and give; stem: \bdidst (\w+ly )?crosse\b
UPDATE stichera SET text = replace(replace(replace(text, ' sweeten ', ' sweetenest '), 'and give drink', 'and givest drink'), ' crosse ', ' cross ')
 WHERE id = 8668 AND length(text) = 346 AND instr(text, ' sweeten ') > 0 AND instr(text, 'and give drink') > 0 AND instr(text, ' crosse ') > 0;
INSERT INTO _guard_tt_grammar VALUES ('stichera 8668', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'stichera 8668 after', 1, count(*) FROM stichera WHERE id = 8668 AND length(text) = 350;
-- stichera 8669 [raphaela] object: Knowing thou
UPDATE stichera SET text = replace(text, 'Knowing thou to', 'Knowing thee to')
 WHERE id = 8669 AND length(text) = 330 AND instr(text, 'Knowing thou to') > 0;
INSERT INTO _guard_tt_grammar VALUES ('stichera 8669', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'stichera 8669 after', 1, count(*) FROM stichera WHERE id = 8669 AND length(text) = 330;
-- stichera 8677 [raphaela] past: thou wove; present: thou wear
UPDATE stichera SET text = replace(replace(text, 'thou wove an', 'thou didst weave an'), 'thou wear this', 'thou wearest this')
 WHERE id = 8677 AND length(text) = 306 AND instr(text, 'thou wove an') > 0 AND instr(text, 'thou wear this') > 0;
INSERT INTO _guard_tt_grammar VALUES ('stichera 8677', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'stichera 8677 after', 1, count(*) FROM stichera WHERE id = 8677 AND length(text) = 316;
-- stichera 8699 [raphaela] object: name thou
UPDATE stichera SET text = replace(text, 'name thou, passion-bearer?', 'name thee, passion-bearer?')
 WHERE id = 8699 AND length(text) = 338 AND instr(text, 'name thou, passion-bearer?') > 0;
INSERT INTO _guard_tt_grammar VALUES ('stichera 8699', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'stichera 8699 after', 1, count(*) FROM stichera WHERE id = 8699 AND length(text) = 338;
-- stichera 8700 [raphaela] present: thou pour; present: thou distribute; present: Thou gladden
UPDATE stichera SET text = replace(replace(replace(text, 'thou pour forth', 'thou pourest forth'), 'distribute', 'distributest'), ' gladden ', ' gladdenest ')
 WHERE id = 8700 AND length(text) = 302 AND instr(text, 'thou pour forth') > 0 AND instr(text, 'distribute') > 0 AND instr(text, ' gladden ') > 0;
INSERT INTO _guard_tt_grammar VALUES ('stichera 8700', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'stichera 8700 after', 1, count(*) FROM stichera WHERE id = 8700 AND length(text) = 310;
-- stichera 8701 [raphaela] object: separate thou; present: thou dance
UPDATE stichera SET text = replace(replace(text, 'separate thou from', 'separate thee from'), 'thou dance in', 'thou dancest in')
 WHERE id = 8701 AND length(text) = 349 AND instr(text, 'separate thou from') > 0 AND instr(text, 'thou dance in') > 0;
INSERT INTO _guard_tt_grammar VALUES ('stichera 8701', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'stichera 8701 after', 1, count(*) FROM stichera WHERE id = 8701 AND length(text) = 351;
-- stichera 8718 [raphaela] present: thou gaze; coord-aux: and are
UPDATE stichera SET text = replace(replace(text, 'thou gaze clearly', 'thou gazest clearly'), 'and are instructed', 'and art instructed')
 WHERE id = 8718 AND length(text) = 323 AND instr(text, 'thou gaze clearly') > 0 AND instr(text, 'and are instructed') > 0;
INSERT INTO _guard_tt_grammar VALUES ('stichera 8718', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'stichera 8718 after', 1, count(*) FROM stichera WHERE id = 8718 AND length(text) = 325;
-- stichera 8736 [raphaela] inverted-aux: have thou; present: Thou bear; manual: why hast thou comest to me
UPDATE stichera SET text = replace(replace(text, 'have thou comest', 'hast thou come'), 'Thou bear the', 'Thou bearest the')
 WHERE id = 8736 AND length(text) = 252 AND instr(text, 'have thou comest') > 0 AND instr(text, 'Thou bear the') > 0;
INSERT INTO _guard_tt_grammar VALUES ('stichera 8736', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'stichera 8736 after', 1, count(*) FROM stichera WHERE id = 8736 AND length(text) = 253;
-- stichera 8778 [raphaela] past: Thou shot
UPDATE stichera SET text = replace(text, 'Thou shot through', 'Thou didst shoot through')
 WHERE id = 8778 AND length(text) = 267 AND instr(text, 'Thou shot through') > 0;
INSERT INTO _guard_tt_grammar VALUES ('stichera 8778', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'stichera 8778 after', 1, count(*) FROM stichera WHERE id = 8778 AND length(text) = 274;
-- stichera 8779 [raphaela] stem: \bdidst (\w+ly )?possesse\b
UPDATE stichera SET text = replace(text, 'possesse', 'possess')
 WHERE id = 8779 AND length(text) = 292 AND instr(text, 'possesse') > 0;
INSERT INTO _guard_tt_grammar VALUES ('stichera 8779', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'stichera 8779 after', 1, count(*) FROM stichera WHERE id = 8779 AND length(text) = 291;
-- stichera 8785 [raphaela] object: know thou
UPDATE stichera SET text = replace(text, 'know thou to', 'know thee to')
 WHERE id = 8785 AND length(text) = 232 AND instr(text, 'know thou to') > 0;
INSERT INTO _guard_tt_grammar VALUES ('stichera 8785', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'stichera 8785 after', 1, count(*) FROM stichera WHERE id = 8785 AND length(text) = 232;
-- stichera 8805 [raphaela] object: found thou
UPDATE stichera SET text = replace(text, 'found thou to', 'found thee to')
 WHERE id = 8805 AND length(text) = 330 AND instr(text, 'found thou to') > 0;
INSERT INTO _guard_tt_grammar VALUES ('stichera 8805', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'stichera 8805 after', 1, count(*) FROM stichera WHERE id = 8805 AND length(text) = 330;
-- stichera 8807 [raphaela] present: thou behold
UPDATE stichera SET text = replace(text, ' behold ', ' beholdest ')
 WHERE id = 8807 AND length(text) = 371 AND instr(text, ' behold ') > 0;
INSERT INTO _guard_tt_grammar VALUES ('stichera 8807', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'stichera 8807 after', 1, count(*) FROM stichera WHERE id = 8807 AND length(text) = 374;
-- stichera 8817 [raphaela] past: thou overthrew; object: remember thou
UPDATE stichera SET text = replace(replace(text, 'overthrew', 'didst overthrow'), 'remember thou.', 'remember thee.')
 WHERE id = 8817 AND length(text) = 339 AND instr(text, 'overthrew') > 0 AND instr(text, 'remember thou.') > 0;
INSERT INTO _guard_tt_grammar VALUES ('stichera 8817', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'stichera 8817 after', 1, count(*) FROM stichera WHERE id = 8817 AND length(text) = 345;
-- stichera 8849 [raphaela] past: Thou ground
UPDATE stichera SET text = replace(text, ' ground ', ' didst grind ')
 WHERE id = 8849 AND length(text) = 300 AND instr(text, ' ground ') > 0;
INSERT INTO _guard_tt_grammar VALUES ('stichera 8849', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'stichera 8849 after', 1, count(*) FROM stichera WHERE id = 8849 AND length(text) = 305;
-- stichera 8850 [raphaela] inverted-aux: did thou
UPDATE stichera SET text = replace(text, 'nor did thou', 'nor didst thou')
 WHERE id = 8850 AND length(text) = 329 AND instr(text, 'nor did thou') > 0;
INSERT INTO _guard_tt_grammar VALUES ('stichera 8850', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'stichera 8850 after', 1, count(*) FROM stichera WHERE id = 8850 AND length(text) = 331;
-- stichera 8876 [raphaela] past: thou overthrew
UPDATE stichera SET text = replace(text, 'overthrew', 'didst overthrow')
 WHERE id = 8876 AND length(text) = 318 AND instr(text, 'overthrew') > 0;
INSERT INTO _guard_tt_grammar VALUES ('stichera 8876', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'stichera 8876 after', 1, count(*) FROM stichera WHERE id = 8876 AND length(text) = 324;
-- stichera 8901 [raphaela] present: thou pray
UPDATE stichera SET text = replace(text, 'thou pray to', 'thou prayest to')
 WHERE id = 8901 AND length(text) = 229 AND instr(text, 'thou pray to') > 0;
INSERT INTO _guard_tt_grammar VALUES ('stichera 8901', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'stichera 8901 after', 1, count(*) FROM stichera WHERE id = 8901 AND length(text) = 232;
-- stichera 8907 [raphaela] present: thou rejoice; coord-past: and placed; stem: \bdidst (\w+ly )?cloth\b
UPDATE stichera SET text = replace(replace(replace(text, 'didst cloth thyself', 'didst clothe thyself'), ' placed ', ' place '), ' rejoice ', ' rejoicest ')
 WHERE id = 8907 AND length(text) = 304 AND instr(text, 'didst cloth thyself') > 0 AND instr(text, ' placed ') > 0 AND instr(text, ' rejoice ') > 0;
INSERT INTO _guard_tt_grammar VALUES ('stichera 8907', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'stichera 8907 after', 1, count(*) FROM stichera WHERE id = 8907 AND length(text) = 306;
-- stichera 8908 [raphaela] coord-past-didst: and cast
UPDATE stichera SET text = replace(text, 'and cast ', 'and didst cast ')
 WHERE id = 8908 AND length(text) = 290 AND instr(text, 'and cast ') > 0;
INSERT INTO _guard_tt_grammar VALUES ('stichera 8908', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'stichera 8908 after', 1, count(*) FROM stichera WHERE id = 8908 AND length(text) = 296;
-- stichera 8956 [raphaela] present: thou behold
UPDATE stichera SET text = replace(text, ' behold ', ' beholdest ')
 WHERE id = 8956 AND length(text) = 324 AND instr(text, ' behold ') > 0;
INSERT INTO _guard_tt_grammar VALUES ('stichera 8956', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'stichera 8956 after', 1, count(*) FROM stichera WHERE id = 8956 AND length(text) = 327;
-- stichera 8967 [raphaela] present: Thou pour; present: thou receive
UPDATE stichera SET text = replace(replace(text, 'ever pour the', 'ever pourest the'), ' receive ', ' receivest ')
 WHERE id = 8967 AND length(text) = 292 AND instr(text, 'ever pour the') > 0 AND instr(text, ' receive ') > 0;
INSERT INTO _guard_tt_grammar VALUES ('stichera 8967', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'stichera 8967 after', 1, count(*) FROM stichera WHERE id = 8967 AND length(text) = 297;
-- stichera 8979 [raphaela] object: causing thou; object: adorning thou
UPDATE stichera SET text = replace(replace(text, 'causing thou to', 'causing thee to'), 'adorning thou with', 'adorning thee with')
 WHERE id = 8979 AND length(text) = 322 AND instr(text, 'causing thou to') > 0 AND instr(text, 'adorning thou with') > 0;
INSERT INTO _guard_tt_grammar VALUES ('stichera 8979', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'stichera 8979 after', 1, count(*) FROM stichera WHERE id = 8979 AND length(text) = 322;
-- stichera 8980 [raphaela] past: thou foretold; coord-copula-REVIEW: and revealed; coord-past: and anointed
UPDATE stichera SET text = replace(replace(text, 'foretold', 'didst foretell'), 'anointed', 'anoint')
 WHERE id = 8980 AND length(text) = 334 AND instr(text, 'foretold') > 0 AND instr(text, 'anointed') > 0;
INSERT INTO _guard_tt_grammar VALUES ('stichera 8980', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'stichera 8980 after', 1, count(*) FROM stichera WHERE id = 8980 AND length(text) = 338;
-- stichera 8981 [raphaela] present: thou behold
UPDATE stichera SET text = replace(text, ' behold ', ' beholdest ')
 WHERE id = 8981 AND length(text) = 334 AND instr(text, ' behold ') > 0;
INSERT INTO _guard_tt_grammar VALUES ('stichera 8981', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'stichera 8981 after', 1, count(*) FROM stichera WHERE id = 8981 AND length(text) = 337;
-- stichera 8989 [raphaela] past-ed: thou established
UPDATE stichera SET text = replace(text, 'firmly established', 'didst firmly establish')
 WHERE id = 8989 AND length(text) = 360 AND instr(text, 'firmly established') > 0;
INSERT INTO _guard_tt_grammar VALUES ('stichera 8989', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'stichera 8989 after', 1, count(*) FROM stichera WHERE id = 8989 AND length(text) = 364;
-- stichera 9000 [raphaela] past: Thou wove; present: thou pray
UPDATE stichera SET text = replace(replace(text, 'Thou wove for', 'Thou didst weave for'), 'thou pray to', 'thou prayest to')
 WHERE id = 9000 AND length(text) = 373 AND instr(text, 'Thou wove for') > 0 AND instr(text, 'thou pray to') > 0;
INSERT INTO _guard_tt_grammar VALUES ('stichera 9000', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'stichera 9000 after', 1, count(*) FROM stichera WHERE id = 9000 AND length(text) = 383;
-- stichera 9013 [raphaela] past: thou gave; stem: \bdidst (\w+ly )?passe\b
UPDATE stichera SET text = replace(replace(text, 'freely gave', 'didst freely give'), 'didst passe through', 'didst pass through')
 WHERE id = 9013 AND length(text) = 322 AND instr(text, 'freely gave') > 0 AND instr(text, 'didst passe through') > 0;
INSERT INTO _guard_tt_grammar VALUES ('stichera 9013', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'stichera 9013 after', 1, count(*) FROM stichera WHERE id = 9013 AND length(text) = 327;
-- stichera 9024 [raphaela] past-ed: thou followed; coord-past: and reached
UPDATE stichera SET text = replace(replace(text, ' reached ', ' reach '), 'blamelessly followed!', 'didst blamelessly follow!')
 WHERE id = 9024 AND length(text) = 332 AND instr(text, ' reached ') > 0 AND instr(text, 'blamelessly followed!') > 0;
INSERT INTO _guard_tt_grammar VALUES ('stichera 9024', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'stichera 9024 after', 1, count(*) FROM stichera WHERE id = 9024 AND length(text) = 334;
-- stichera 9051 [raphaela] present: thou behold; present: Thou delight
UPDATE stichera SET text = replace(replace(text, ' behold ', ' beholdest '), ' delight ', ' delightest ')
 WHERE id = 9051 AND length(text) = 341 AND instr(text, ' behold ') > 0 AND instr(text, ' delight ') > 0;
INSERT INTO _guard_tt_grammar VALUES ('stichera 9051', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'stichera 9051 after', 1, count(*) FROM stichera WHERE id = 9051 AND length(text) = 347;
-- stichera 9059 [raphaela] past-ed: Thou presented
UPDATE stichera SET text = replace(text, 'openly presented', 'didst openly present')
 WHERE id = 9059 AND length(text) = 252 AND instr(text, 'openly presented') > 0;
INSERT INTO _guard_tt_grammar VALUES ('stichera 9059', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'stichera 9059 after', 1, count(*) FROM stichera WHERE id = 9059 AND length(text) = 256;
-- stichera 9065 [raphaela] past-ed: thou followed; coord-past: and reached
UPDATE stichera SET text = replace(replace(text, ' reached ', ' reach '), 'blamelessly followed!', 'didst blamelessly follow!')
 WHERE id = 9065 AND length(text) = 332 AND instr(text, ' reached ') > 0 AND instr(text, 'blamelessly followed!') > 0;
INSERT INTO _guard_tt_grammar VALUES ('stichera 9065', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'stichera 9065 after', 1, count(*) FROM stichera WHERE id = 9065 AND length(text) = 334;
-- stichera 9081 [raphaela] coord-copula: and wore
UPDATE stichera SET text = replace(text, 'and wore the', 'and didst wear the')
 WHERE id = 9081 AND length(text) = 331 AND instr(text, 'and wore the') > 0;
INSERT INTO _guard_tt_grammar VALUES ('stichera 9081', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'stichera 9081 after', 1, count(*) FROM stichera WHERE id = 9081 AND length(text) = 337;
-- stichera 9095 [raphaela] coord-past: and showed
UPDATE stichera SET text = replace(text, ' showed ', ' show ')
 WHERE id = 9095 AND length(text) = 297 AND instr(text, ' showed ') > 0;
INSERT INTO _guard_tt_grammar VALUES ('stichera 9095', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'stichera 9095 after', 1, count(*) FROM stichera WHERE id = 9095 AND length(text) = 295;
-- stichera 9118 [raphaela] present: thou join
UPDATE stichera SET text = replace(text, 'thou join the', 'thou joinest the')
 WHERE id = 9118 AND length(text) = 322 AND instr(text, 'thou join the') > 0;
INSERT INTO _guard_tt_grammar VALUES ('stichera 9118', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'stichera 9118 after', 1, count(*) FROM stichera WHERE id = 9118 AND length(text) = 325;
-- stichera 9119 [raphaela] past-ed: thou drowned
UPDATE stichera SET text = replace(text, 'courageously drowned', 'didst courageously drown')
 WHERE id = 9119 AND length(text) = 329 AND instr(text, 'courageously drowned') > 0;
INSERT INTO _guard_tt_grammar VALUES ('stichera 9119', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'stichera 9119 after', 1, count(*) FROM stichera WHERE id = 9119 AND length(text) = 333;
-- stichera 9120 [raphaela] present: thou live; coord-present: and hold
UPDATE stichera SET text = replace(replace(text, 'thou live forever,', 'thou livest forever,'), 'and hold it', 'and holdest it')
 WHERE id = 9120 AND length(text) = 327 AND instr(text, 'thou live forever,') > 0 AND instr(text, 'and hold it') > 0;
INSERT INTO _guard_tt_grammar VALUES ('stichera 9120', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'stichera 9120 after', 1, count(*) FROM stichera WHERE id = 9120 AND length(text) = 332;
-- stichera 9156 [raphaela] object: Beholding Thou; object: Venerating Thou
UPDATE stichera SET text = replace(replace(text, 'Beholding Thou, the', 'Beholding Thee, the'), 'Venerating Thou, we', 'Venerating Thee, we')
 WHERE id = 9156 AND length(text) = 682 AND instr(text, 'Beholding Thou, the') > 0 AND instr(text, 'Venerating Thou, we') > 0;
INSERT INTO _guard_tt_grammar VALUES ('stichera 9156', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'stichera 9156 after', 1, count(*) FROM stichera WHERE id = 9156 AND length(text) = 682;
-- stichera 9165 [raphaela] object: showing thou
UPDATE stichera SET text = replace(text, 'showing thou to', 'showing thee to')
 WHERE id = 9165 AND length(text) = 317 AND instr(text, 'showing thou to') > 0;
INSERT INTO _guard_tt_grammar VALUES ('stichera 9165', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'stichera 9165 after', 1, count(*) FROM stichera WHERE id = 9165 AND length(text) = 317;
-- stichera 9166 [raphaela] past-ed: thou endured
UPDATE stichera SET text = replace(text, 'valiantly endured', 'didst valiantly endure')
 WHERE id = 9166 AND length(text) = 325 AND instr(text, 'valiantly endured') > 0;
INSERT INTO _guard_tt_grammar VALUES ('stichera 9166', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'stichera 9166 after', 1, count(*) FROM stichera WHERE id = 9166 AND length(text) = 330;
-- stichera 9178 [raphaela] object: had Thou
UPDATE stichera SET text = replace(text, 'had Thou as', 'had Thee as')
 WHERE id = 9178 AND length(text) = 215 AND instr(text, 'had Thou as') > 0;
INSERT INTO _guard_tt_grammar VALUES ('stichera 9178', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'stichera 9178 after', 1, count(*) FROM stichera WHERE id = 9178 AND length(text) = 215;
-- stichera 9181 [raphaela] present: Thou intercede; coord-past: and received
UPDATE stichera SET text = replace(replace(text, 'received', 'receive'), 'intercede', 'intercedest')
 WHERE id = 9181 AND length(text) = 441 AND instr(text, 'received') > 0 AND instr(text, 'intercede') > 0;
INSERT INTO _guard_tt_grammar VALUES ('stichera 9181', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'stichera 9181 after', 1, count(*) FROM stichera WHERE id = 9181 AND length(text) = 442;
-- stichera 9209 [raphaela] object: hymn thou
UPDATE stichera SET text = replace(text, 'hymn thou with', 'hymn thee with')
 WHERE id = 9209 AND length(text) = 303 AND instr(text, 'hymn thou with') > 0;
INSERT INTO _guard_tt_grammar VALUES ('stichera 9209', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'stichera 9209 after', 1, count(*) FROM stichera WHERE id = 9209 AND length(text) = 303;
-- stichera 9211 [raphaela] past: thou wrote
UPDATE stichera SET text = replace(text, 'mystically wrote', 'didst mystically write')
 WHERE id = 9211 AND length(text) = 290 AND instr(text, 'mystically wrote') > 0;
INSERT INTO _guard_tt_grammar VALUES ('stichera 9211', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'stichera 9211 after', 1, count(*) FROM stichera WHERE id = 9211 AND length(text) = 296;
-- stichera 9214 [raphaela] object: hymn thou
UPDATE stichera SET text = replace(text, 'hymn thou as', 'hymn thee as')
 WHERE id = 9214 AND length(text) = 458 AND instr(text, 'hymn thou as') > 0;
INSERT INTO _guard_tt_grammar VALUES ('stichera 9214', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'stichera 9214 after', 1, count(*) FROM stichera WHERE id = 9214 AND length(text) = 458;
-- stichera 9247 [raphaela] past: thou overtook; coord-past: and revealed
UPDATE stichera SET text = replace(replace(text, 'overtook', 'didst overtake'), 'revealed', 'reveal')
 WHERE id = 9247 AND length(text) = 416 AND instr(text, 'overtook') > 0 AND instr(text, 'revealed') > 0;
INSERT INTO _guard_tt_grammar VALUES ('stichera 9247', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'stichera 9247 after', 1, count(*) FROM stichera WHERE id = 9247 AND length(text) = 420;
-- stichera 9267 [raphaela] stem: \bdidst (\w+ly )?blesse\b
UPDATE stichera SET text = replace(text, ' blesse, ', ' bless, ')
 WHERE id = 9267 AND length(text) = 303 AND instr(text, ' blesse, ') > 0;
INSERT INTO _guard_tt_grammar VALUES ('stichera 9267', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'stichera 9267 after', 1, count(*) FROM stichera WHERE id = 9267 AND length(text) = 302;
-- stichera 9268 [raphaela] past-ed: thou received
UPDATE stichera SET text = replace(text, 'openly received', 'didst openly receive')
 WHERE id = 9268 AND length(text) = 265 AND instr(text, 'openly received') > 0;
INSERT INTO _guard_tt_grammar VALUES ('stichera 9268', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'stichera 9268 after', 1, count(*) FROM stichera WHERE id = 9268 AND length(text) = 270;
-- stichera 9270 [raphaela] past-ed: thou followed; coord-past: and reached
UPDATE stichera SET text = replace(replace(text, ' reached ', ' reach '), 'blamelessly followed!', 'didst blamelessly follow!')
 WHERE id = 9270 AND length(text) = 332 AND instr(text, ' reached ') > 0 AND instr(text, 'blamelessly followed!') > 0;
INSERT INTO _guard_tt_grammar VALUES ('stichera 9270', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'stichera 9270 after', 1, count(*) FROM stichera WHERE id = 9270 AND length(text) = 334;
-- stichera 9291 [raphaela] past-ed: thou enlightened; object: acknowledge thou
UPDATE stichera SET text = replace(replace(text, 'brilliantly enlightened', 'didst brilliantly enlighten'), 'acknowledge thou to', 'acknowledge thee to')
 WHERE id = 9291 AND length(text) = 367 AND instr(text, 'brilliantly enlightened') > 0 AND instr(text, 'acknowledge thou to') > 0;
INSERT INTO _guard_tt_grammar VALUES ('stichera 9291', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'stichera 9291 after', 1, count(*) FROM stichera WHERE id = 9291 AND length(text) = 371;
-- stichera 9361 [raphaela] object: revealing thou
UPDATE stichera SET text = replace(text, 'revealing thou to', 'revealing thee to')
 WHERE id = 9361 AND length(text) = 336 AND instr(text, 'revealing thou to') > 0;
INSERT INTO _guard_tt_grammar VALUES ('stichera 9361', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'stichera 9361 after', 1, count(*) FROM stichera WHERE id = 9361 AND length(text) = 336;
-- stichera 9364 [raphaela] past: thou overthrew
UPDATE stichera SET text = replace(text, 'overthrew', 'didst overthrow')
 WHERE id = 9364 AND length(text) = 521 AND instr(text, 'overthrew') > 0;
INSERT INTO _guard_tt_grammar VALUES ('stichera 9364', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'stichera 9364 after', 1, count(*) FROM stichera WHERE id = 9364 AND length(text) = 527;
-- stichera 9366 [raphaela] past: thou overcame
UPDATE stichera SET text = replace(text, 'bravely overcame', 'didst bravely overcome')
 WHERE id = 9366 AND length(text) = 327 AND instr(text, 'bravely overcame') > 0;
INSERT INTO _guard_tt_grammar VALUES ('stichera 9366', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'stichera 9366 after', 1, count(*) FROM stichera WHERE id = 9366 AND length(text) = 333;
-- stichera 9373 [raphaela] present: thou behold; coord-aux: and are
UPDATE stichera SET text = replace(replace(text, ' behold ', ' beholdest '), 'and are ever', 'and art ever')
 WHERE id = 9373 AND length(text) = 442 AND instr(text, ' behold ') > 0 AND instr(text, 'and are ever') > 0;
INSERT INTO _guard_tt_grammar VALUES ('stichera 9373', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'stichera 9373 after', 1, count(*) FROM stichera WHERE id = 9373 AND length(text) = 445;
-- stichera 9400 [raphaela] past-ed: Thou endured; coord-past: and directed
UPDATE stichera SET text = replace(replace(text, 'directed', 'direct'), 'courageously endured', 'didst courageously endure')
 WHERE id = 9400 AND length(text) = 252 AND instr(text, 'directed') > 0 AND instr(text, 'courageously endured') > 0;
INSERT INTO _guard_tt_grammar VALUES ('stichera 9400', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'stichera 9400 after', 1, count(*) FROM stichera WHERE id = 9400 AND length(text) = 255;
-- stichera 9448 [raphaela] past-ed: Thou trampled
UPDATE stichera SET text = replace(text, 'manfully trampled', 'didst manfully trample')
 WHERE id = 9448 AND length(text) = 333 AND instr(text, 'manfully trampled') > 0;
INSERT INTO _guard_tt_grammar VALUES ('stichera 9448', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'stichera 9448 after', 1, count(*) FROM stichera WHERE id = 9448 AND length(text) = 338;
-- stichera 9449 [raphaela] present: thou intercede
UPDATE stichera SET text = replace(text, 'intercede', 'intercedest')
 WHERE id = 9449 AND length(text) = 355 AND instr(text, 'intercede') > 0;
INSERT INTO _guard_tt_grammar VALUES ('stichera 9449', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'stichera 9449 after', 1, count(*) FROM stichera WHERE id = 9449 AND length(text) = 357;
-- stichera 9458 [raphaela] object: dragging thou; present: thou pray
UPDATE stichera SET text = replace(replace(text, 'dragging thou like', 'dragging thee like'), 'thou pray boldly', 'thou prayest boldly')
 WHERE id = 9458 AND length(text) = 431 AND instr(text, 'dragging thou like') > 0 AND instr(text, 'thou pray boldly') > 0;
INSERT INTO _guard_tt_grammar VALUES ('stichera 9458', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'stichera 9458 after', 1, count(*) FROM stichera WHERE id = 9458 AND length(text) = 434;
-- stichera 9459 [raphaela] subject-thee: after thee wast; object: showing thou
UPDATE stichera SET text = replace(replace(text, 'showing thou no', 'showing thee no'), 'after thee wast', 'after thou wast')
 WHERE id = 9459 AND length(text) = 450 AND instr(text, 'showing thou no') > 0 AND instr(text, 'after thee wast') > 0;
INSERT INTO _guard_tt_grammar VALUES ('stichera 9459', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'stichera 9459 after', 1, count(*) FROM stichera WHERE id = 9459 AND length(text) = 450;
-- stichera 9460 [raphaela] past-ed: Thou stripped
UPDATE stichera SET text = replace(text, 'manfully stripped', 'didst manfully strip')
 WHERE id = 9460 AND length(text) = 609 AND instr(text, 'manfully stripped') > 0;
INSERT INTO _guard_tt_grammar VALUES ('stichera 9460', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'stichera 9460 after', 1, count(*) FROM stichera WHERE id = 9460 AND length(text) = 612;
-- stichera 9543 [raphaela] object: sending thou; coord-past: and gained
UPDATE stichera SET text = replace(replace(text, 'sending thou, her', 'sending thee, her'), ' gained ', ' gain ')
 WHERE id = 9543 AND length(text) = 320 AND instr(text, 'sending thou, her') > 0 AND instr(text, ' gained ') > 0;
INSERT INTO _guard_tt_grammar VALUES ('stichera 9543', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'stichera 9543 after', 1, count(*) FROM stichera WHERE id = 9543 AND length(text) = 318;
-- stichera 9551 [raphaela] past-ed: Thou revealed
UPDATE stichera SET text = replace(text, 'openly revealed', 'didst openly reveal')
 WHERE id = 9551 AND length(text) = 328 AND instr(text, 'openly revealed') > 0;
INSERT INTO _guard_tt_grammar VALUES ('stichera 9551', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'stichera 9551 after', 1, count(*) FROM stichera WHERE id = 9551 AND length(text) = 332;
-- stichera 9554 [raphaela] object: see Thou
UPDATE stichera SET text = replace(text, 'see Thou, the', 'see Thee, the')
 WHERE id = 9554 AND length(text) = 269 AND instr(text, 'see Thou, the') > 0;
INSERT INTO _guard_tt_grammar VALUES ('stichera 9554', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'stichera 9554 after', 1, count(*) FROM stichera WHERE id = 9554 AND length(text) = 269;
-- stichera 10799 [raphaela] past-ed: thou followed; coord-past: and reached
UPDATE stichera SET text = replace(replace(text, ' reached ', ' reach '), 'blamelessly followed!', 'didst blamelessly follow!')
 WHERE id = 10799 AND length(text) = 340 AND instr(text, ' reached ') > 0 AND instr(text, 'blamelessly followed!') > 0;
INSERT INTO _guard_tt_grammar VALUES ('stichera 10799', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'stichera 10799 after', 1, count(*) FROM stichera WHERE id = 10799 AND length(text) = 342;
-- troparia 36847 [algorithmic-yy2tt] object: enriching thou; oca: 2024-01-02.docx
UPDATE troparia SET text = 'Forsaking the beauty as well as the corruption of this world,
thou didst settle in the monastery of Saróv, O Saint.
There thou didst live an angelic life,
becoming for many the way to salvation.
Therefore, Christ has glorified thee, O Father Seraphim,
enriching thee with abundant healing and miracles.
So we cry to thee: Save us by thy prayers, venerable Seraphim, our father!', source = 'oca-menaion'
 WHERE id = 36847 AND text = 'Forsaking the beauty as well as the corruption of this world,
thou didst settle in the monastery of Sarov, O Saint.
There thou didst live an angelic life,
becoming for many the way to salvation.
Therefore, Christ has glorified thee, Father Seraphim,
enriching thou with abundant healing and miracles.
So we cry to thee: "Save us by thy prayers, venerable Seraphim, our father."';
INSERT INTO _guard_tt_grammar VALUES ('troparia 36847', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 36847 after', 1, count(*) FROM troparia WHERE id = 36847 AND length(text) = 377;
-- troparia 36850 [algorithmic-yy2tt] present: thou stand
UPDATE troparia SET text = replace(text, 'ever stand with', 'ever standest with')
 WHERE id = 36850 AND length(text) = 229 AND instr(text, 'ever stand with') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 36850', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 36850 after', 1, count(*) FROM troparia WHERE id = 36850 AND length(text) = 232;
-- troparia 36854 [algorithmic-yy2tt] present: thou gush
UPDATE troparia SET text = replace(text, 'thou gush forth', 'thou gushest forth')
 WHERE id = 36854 AND length(text) = 445 AND instr(text, 'thou gush forth') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 36854', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 36854 after', 1, count(*) FROM troparia WHERE id = 36854 AND length(text) = 448;
-- troparia 36857 [algorithmic-yy2tt] past-ed: thou proclaimed
UPDATE troparia SET text = replace(text, 'clearly proclaimed', 'didst clearly proclaim')
 WHERE id = 36857 AND length(text) = 211 AND instr(text, 'clearly proclaimed') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 36857', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 36857 after', 1, count(*) FROM troparia WHERE id = 36857 AND length(text) = 215;
-- troparia 36859 [algorithmic-yy2tt] object: offers Thou
UPDATE troparia SET text = replace(text, 'Thou...")', 'Thee...")')
 WHERE id = 36859 AND length(text) = 292 AND instr(text, 'Thou...")') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 36859', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 36859 after', 1, count(*) FROM troparia WHERE id = 36859 AND length(text) = 292;
-- troparia 36861 [algorithmic-yy2tt] present: thou live
UPDATE troparia SET text = replace(text, 'thou live after', 'thou livest after')
 WHERE id = 36861 AND length(text) = 264 AND instr(text, 'thou live after') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 36861', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 36861 after', 1, count(*) FROM troparia WHERE id = 36861 AND length(text) = 266;
-- troparia 36875 [algorithmic-yy2tt] coord-past: and followed
UPDATE troparia SET text = replace(text, 'followed', 'follow')
 WHERE id = 36875 AND length(text) = 308 AND instr(text, 'followed') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 36875', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 36875 after', 1, count(*) FROM troparia WHERE id = 36875 AND length(text) = 306;
-- troparia 36882 [algorithmic-yy2tt] past-ed: thou vanquished
UPDATE troparia SET text = replace(text, 'completely vanquished', 'didst completely vanquish')
 WHERE id = 36882 AND length(text) = 286 AND instr(text, 'completely vanquished') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 36882', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 36882 after', 1, count(*) FROM troparia WHERE id = 36882 AND length(text) = 290;
-- troparia 36883 [algorithmic-yy2tt] coord-past: and followed
UPDATE troparia SET text = replace(text, 'followed', 'follow')
 WHERE id = 36883 AND length(text) = 317 AND instr(text, 'followed') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 36883', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 36883 after', 1, count(*) FROM troparia WHERE id = 36883 AND length(text) = 315;
-- troparia 36887 [algorithmic-yy2tt] coord-past: and followed
UPDATE troparia SET text = replace(text, 'followed', 'follow')
 WHERE id = 36887 AND length(text) = 306 AND instr(text, 'followed') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 36887', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 36887 after', 1, count(*) FROM troparia WHERE id = 36887 AND length(text) = 304;
-- troparia 36889 [algorithmic-yy2tt] coord-past: and followed
UPDATE troparia SET text = replace(text, 'followed', 'follow')
 WHERE id = 36889 AND length(text) = 314 AND instr(text, 'followed') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 36889', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 36889 after', 1, count(*) FROM troparia WHERE id = 36889 AND length(text) = 312;
-- troparia 36890 [algorithmic-yy2tt] object: Knowing Thou; oca: 2024-01-07.docx
UPDATE troparia SET text = 'Today Thou hast shone forth to the world, O Lord,
and the light of Thy countenance has been marked on us.
Knowing Thee, we sing Thy praises:
“Thou hast come and revealed Thyself,
O unapproachable Light.”', source = 'oca-menaion'
 WHERE id = 36890 AND text = 'Today Thou hast shown forth to the world, O Lord,
and the light of Thy countenance has been marked on us.
Knowing Thou, we sing Thy praises.
Thou hast come and revealed Thyself,
O unapproachable Light.';
INSERT INTO _guard_tt_grammar VALUES ('troparia 36890', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 36890 after', 1, count(*) FROM troparia WHERE id = 36890 AND length(text) = 203;
-- troparia 36891 [algorithmic-yy2tt] vocative: Thou, O Lord, were
UPDATE troparia SET text = replace(text, 'Lord were baptized', 'Lord wast baptized')
 WHERE id = 36891 AND length(text) = 344 AND instr(text, 'Lord were baptized') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 36891', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 36891 after', 1, count(*) FROM troparia WHERE id = 36891 AND length(text) = 344;
-- troparia 36893 [algorithmic-yy2tt] object: Knowing Thou; oca: 2024-01-07.docx
UPDATE troparia SET text = 'Today Thou hast shone forth to the world, O Lord,
and the light of Thy countenance has been marked on us.
Knowing Thee, we sing Thy praises:
“Thou hast come and revealed Thyself,
O unapproachable Light.”', source = 'oca-menaion'
 WHERE id = 36893 AND text = 'Today Thou hast shown forth to the world, O Lord,
and the light of Thy countenance has been marked on us.
Knowing Thou, we sing Thy praises.
Thou hast come and revealed Thyself,
O unapproachable Light.';
INSERT INTO _guard_tt_grammar VALUES ('troparia 36893', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 36893 after', 1, count(*) FROM troparia WHERE id = 36893 AND length(text) = 203;
-- troparia 36894 [algorithmic-yy2tt] vocative: Thou, O Lord, were
UPDATE troparia SET text = replace(text, 'Lord were baptized', 'Lord wast baptized')
 WHERE id = 36894 AND length(text) = 344 AND instr(text, 'Lord were baptized') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 36894', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 36894 after', 1, count(*) FROM troparia WHERE id = 36894 AND length(text) = 344;
-- troparia 36901 [algorithmic-yy2tt] object: beheld Thou
UPDATE troparia SET text = replace(text, 'beheld Thou in', 'beheld Thee in')
 WHERE id = 36901 AND length(text) = 368 AND instr(text, 'beheld Thou in') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 36901', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 36901 after', 1, count(*) FROM troparia WHERE id = 36901 AND length(text) = 368;
-- troparia 36903 [algorithmic-yy2tt] object: Knowing Thou; oca: 2024-01-07.docx
UPDATE troparia SET text = 'Today Thou hast shone forth to the world, O Lord,
and the light of Thy countenance has been marked on us.
Knowing Thee, we sing Thy praises:
“Thou hast come and revealed Thyself,
O unapproachable Light.”', source = 'oca-menaion'
 WHERE id = 36903 AND text = 'Today Thou hast shown forth to the world, O Lord,
and the light of Thy countenance has been marked on us.
Knowing Thou, we sing Thy praises.
Thou hast come and revealed Thyself,
O unapproachable Light.';
INSERT INTO _guard_tt_grammar VALUES ('troparia 36903', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 36903 after', 1, count(*) FROM troparia WHERE id = 36903 AND length(text) = 203;
-- troparia 36904 [algorithmic-yy2tt] vocative: Thou, O Lord, were
UPDATE troparia SET text = replace(text, 'Lord were baptized', 'Lord wast baptized')
 WHERE id = 36904 AND length(text) = 344 AND instr(text, 'Lord were baptized') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 36904', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 36904 after', 1, count(*) FROM troparia WHERE id = 36904 AND length(text) = 344;
-- troparia 36905 [algorithmic-yy2tt] present: thou shine
UPDATE troparia SET text = replace(text, 'thou shine like', 'thou shinest like')
 WHERE id = 36905 AND length(text) = 457 AND instr(text, 'thou shine like') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 36905', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 36905 after', 1, count(*) FROM troparia WHERE id = 36905 AND length(text) = 459;
-- troparia 36914 [algorithmic-yy2tt] stem: \bdidst (\w+ly )?aspir\b
UPDATE troparia SET text = replace(text, 'didst aspir to', 'didst aspire to')
 WHERE id = 36914 AND length(text) = 555 AND instr(text, 'didst aspir to') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 36914', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 36914 after', 1, count(*) FROM troparia WHERE id = 36914 AND length(text) = 556;
-- troparia 36920 [algorithmic-yy2tt] past: thou partook; coord-past: and gathered
UPDATE troparia SET text = replace(replace(text, 'gathered', 'gather'), ' partook ', ' didst partake ')
 WHERE id = 36920 AND length(text) = 268 AND instr(text, 'gathered') > 0 AND instr(text, ' partook ') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 36920', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 36920 after', 1, count(*) FROM troparia WHERE id = 36920 AND length(text) = 272;
-- troparia 36927 [algorithmic-yy2tt] object: Knowing Thou; oca: 2024-01-07.docx
UPDATE troparia SET text = 'Today Thou hast shone forth to the world, O Lord,
and the light of Thy countenance has been marked on us.
Knowing Thee, we sing Thy praises:
“Thou hast come and revealed Thyself,
O unapproachable Light.”', source = 'oca-menaion'
 WHERE id = 36927 AND text = 'Today Thou hast shown forth to the world, O Lord,
and the light of Thy countenance has been marked on us.
Knowing Thou, we sing Thy praises.
Thou hast come and revealed Thyself,
O unapproachable Light.';
INSERT INTO _guard_tt_grammar VALUES ('troparia 36927', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 36927 after', 1, count(*) FROM troparia WHERE id = 36927 AND length(text) = 203;
-- troparia 36928 [algorithmic-yy2tt] vocative: Thou, O Lord, were
UPDATE troparia SET text = replace(text, 'Lord were baptized', 'Lord wast baptized')
 WHERE id = 36928 AND length(text) = 344 AND instr(text, 'Lord were baptized') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 36928', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 36928 after', 1, count(*) FROM troparia WHERE id = 36928 AND length(text) = 344;
-- troparia 36930 [algorithmic-yy2tt] past: thou laid
UPDATE troparia SET text = replace(text, 'thou laid down', 'thou didst lay down')
 WHERE id = 36930 AND length(text) = 262 AND instr(text, 'thou laid down') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 36930', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 36930 after', 1, count(*) FROM troparia WHERE id = 36930 AND length(text) = 267;
-- troparia 36938 [algorithmic-yy2tt] object: Knowing Thou; oca: 2024-01-07.docx
UPDATE troparia SET text = 'Today Thou hast shone forth to the world, O Lord,
and the light of Thy countenance has been marked on us.
Knowing Thee, we sing Thy praises:
“Thou hast come and revealed Thyself,
O unapproachable Light.”', source = 'oca-menaion'
 WHERE id = 36938 AND text = 'Today Thou hast shown forth to the world, O Lord,
and the light of Thy countenance has been marked on us.
Knowing Thou, we sing Thy praises.
Thou hast come and revealed Thyself,
O unapproachable Light.';
INSERT INTO _guard_tt_grammar VALUES ('troparia 36938', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 36938 after', 1, count(*) FROM troparia WHERE id = 36938 AND length(text) = 203;
-- troparia 36939 [algorithmic-yy2tt] vocative: Thou, O Lord, were
UPDATE troparia SET text = replace(text, 'Lord were baptized', 'Lord wast baptized')
 WHERE id = 36939 AND length(text) = 344 AND instr(text, 'Lord were baptized') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 36939', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 36939 after', 1, count(*) FROM troparia WHERE id = 36939 AND length(text) = 344;
-- troparia 36944 [algorithmic-yy2tt] vocative: thou, our Father Marcian, have
UPDATE troparia SET text = replace(text, 'Marcian, have slain', 'Marcian, hast slain')
 WHERE id = 36944 AND length(text) = 245 AND instr(text, 'Marcian, have slain') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 36944', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 36944 after', 1, count(*) FROM troparia WHERE id = 36944 AND length(text) = 245;
-- troparia 36952 [algorithmic-yy2tt] coord-past: and lived
UPDATE troparia SET text = replace(text, 'and lived with', 'and live with')
 WHERE id = 36952 AND length(text) = 482 AND instr(text, 'and lived with') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 36952', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 36952 after', 1, count(*) FROM troparia WHERE id = 36952 AND length(text) = 481;
-- troparia 36953 [algorithmic-yy2tt] object: Knowing Thou; oca: 2024-01-07.docx
UPDATE troparia SET text = 'Today Thou hast shone forth to the world, O Lord,
and the light of Thy countenance has been marked on us.
Knowing Thee, we sing Thy praises:
“Thou hast come and revealed Thyself,
O unapproachable Light.”', source = 'oca-menaion'
 WHERE id = 36953 AND text = 'Today Thou hast shown forth to the world, O Lord,
and the light of Thy countenance has been marked on us.
Knowing Thou, we sing Thy praises.
Thou hast come and revealed Thyself,
O unapproachable Light.';
INSERT INTO _guard_tt_grammar VALUES ('troparia 36953', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 36953 after', 1, count(*) FROM troparia WHERE id = 36953 AND length(text) = 203;
-- troparia 36954 [algorithmic-yy2tt] vocative: Thou, O Lord, were
UPDATE troparia SET text = replace(text, 'Lord were baptized', 'Lord wast baptized')
 WHERE id = 36954 AND length(text) = 344 AND instr(text, 'Lord were baptized') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 36954', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 36954 after', 1, count(*) FROM troparia WHERE id = 36954 AND length(text) = 344;
-- troparia 36961 [algorithmic-yy2tt] object: Knowing Thou; oca: 2024-01-07.docx
UPDATE troparia SET text = 'Today Thou hast shone forth to the world, O Lord,
and the light of Thy countenance has been marked on us.
Knowing Thee, we sing Thy praises:
“Thou hast come and revealed Thyself,
O unapproachable Light.”', source = 'oca-menaion'
 WHERE id = 36961 AND text = 'Today Thou hast shown forth to the world, O Lord,
and the light of Thy countenance has been marked on us.
Knowing Thou, we sing Thy praises.
Thou hast come and revealed Thyself,
O unapproachable Light.';
INSERT INTO _guard_tt_grammar VALUES ('troparia 36961', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 36961 after', 1, count(*) FROM troparia WHERE id = 36961 AND length(text) = 203;
-- troparia 36962 [algorithmic-yy2tt] vocative: Thou, O Lord, were
UPDATE troparia SET text = replace(text, 'Lord were baptized', 'Lord wast baptized')
 WHERE id = 36962 AND length(text) = 344 AND instr(text, 'Lord were baptized') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 36962', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 36962 after', 1, count(*) FROM troparia WHERE id = 36962 AND length(text) = 344;
-- troparia 36964 [algorithmic-yy2tt] present: thou gush; present: thou nourish
UPDATE troparia SET text = replace(replace(text, 'mystically gush forth', 'mystically gushest forth'), ' nourish ', ' nourishest ')
 WHERE id = 36964 AND length(text) = 379 AND instr(text, 'mystically gush forth') > 0 AND instr(text, ' nourish ') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 36964', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 36964 after', 1, count(*) FROM troparia WHERE id = 36964 AND length(text) = 385;
-- troparia 36973 [algorithmic-yy2tt] coord-past: and kept
UPDATE troparia SET text = replace(text, 'and kept the', 'and keep the')
 WHERE id = 36973 AND length(text) = 272 AND instr(text, 'and kept the') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 36973', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 36973 after', 1, count(*) FROM troparia WHERE id = 36973 AND length(text) = 272;
-- troparia 36974 [algorithmic-yy2tt] object: Knowing Thou; oca: 2024-01-07.docx
UPDATE troparia SET text = 'Today Thou hast shone forth to the world, O Lord,
and the light of Thy countenance has been marked on us.
Knowing Thee, we sing Thy praises:
“Thou hast come and revealed Thyself,
O unapproachable Light.”', source = 'oca-menaion'
 WHERE id = 36974 AND text = 'Today Thou hast shown forth to the world, O Lord,
and the light of Thy countenance has been marked on us.
Knowing Thou, we sing Thy praises.
Thou hast come and revealed Thyself,
O unapproachable Light.';
INSERT INTO _guard_tt_grammar VALUES ('troparia 36974', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 36974 after', 1, count(*) FROM troparia WHERE id = 36974 AND length(text) = 203;
-- troparia 36975 [algorithmic-yy2tt] vocative: Thou, O Lord, were
UPDATE troparia SET text = replace(text, 'Lord were baptized', 'Lord wast baptized')
 WHERE id = 36975 AND length(text) = 344 AND instr(text, 'Lord were baptized') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 36975', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 36975 after', 1, count(*) FROM troparia WHERE id = 36975 AND length(text) = 344;
-- troparia 36992 [algorithmic-yy2tt] stem: \bdidst (\w+ly )?passe\b
UPDATE troparia SET text = replace(text, 'didst passe over', 'didst pass over')
 WHERE id = 36992 AND length(text) = 299 AND instr(text, 'didst passe over') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 36992', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 36992 after', 1, count(*) FROM troparia WHERE id = 36992 AND length(text) = 298;
-- troparia 36994 [algorithmic-yy2tt] object: Knowing Thou; oca: 2024-01-07.docx
UPDATE troparia SET text = 'Today Thou hast shone forth to the world, O Lord,
and the light of Thy countenance has been marked on us.
Knowing Thee, we sing Thy praises:
“Thou hast come and revealed Thyself,
O unapproachable Light.”', source = 'oca-menaion'
 WHERE id = 36994 AND text = 'Today Thou hast shown forth to the world, O Lord,
and the light of Thy countenance has been marked on us.
Knowing Thou, we sing Thy praises.
Thou hast come and revealed Thyself,
O unapproachable Light.';
INSERT INTO _guard_tt_grammar VALUES ('troparia 36994', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 36994 after', 1, count(*) FROM troparia WHERE id = 36994 AND length(text) = 203;
-- troparia 36995 [algorithmic-yy2tt] vocative: Thou, O Lord, were
UPDATE troparia SET text = replace(text, 'Lord were baptized', 'Lord wast baptized')
 WHERE id = 36995 AND length(text) = 344 AND instr(text, 'Lord were baptized') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 36995', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 36995 after', 1, count(*) FROM troparia WHERE id = 36995 AND length(text) = 344;
-- troparia 37006 [algorithmic-yy2tt] past: thou slew
UPDATE troparia SET text = replace(text, 'thou slew the', 'thou didst slay the')
 WHERE id = 37006 AND length(text) = 262 AND instr(text, 'thou slew the') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 37006', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 37006 after', 1, count(*) FROM troparia WHERE id = 37006 AND length(text) = 268;
-- troparia 37007 [algorithmic-yy2tt] coord-past: and followed
UPDATE troparia SET text = replace(text, 'followed', 'follow')
 WHERE id = 37007 AND length(text) = 323 AND instr(text, 'followed') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 37007', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 37007 after', 1, count(*) FROM troparia WHERE id = 37007 AND length(text) = 321;
-- troparia 37013 [algorithmic-yy2tt] coord-past: and overcame
UPDATE troparia SET text = replace(text, 'overcame', 'overcome')
 WHERE id = 37013 AND length(text) = 328 AND instr(text, 'overcame') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 37013', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 37013 after', 1, count(*) FROM troparia WHERE id = 37013 AND length(text) = 328;
-- troparia 37014 [algorithmic-yy2tt] coord-past: and followed
UPDATE troparia SET text = replace(text, 'followed', 'follow')
 WHERE id = 37014 AND length(text) = 309 AND instr(text, 'followed') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 37014', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 37014 after', 1, count(*) FROM troparia WHERE id = 37014 AND length(text) = 307;
-- troparia 37015 [algorithmic-yy2tt] present: thou shine
UPDATE troparia SET text = replace(text, 'thou shine on', 'thou shinest on')
 WHERE id = 37015 AND length(text) = 258 AND instr(text, 'thou shine on') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 37015', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 37015 after', 1, count(*) FROM troparia WHERE id = 37015 AND length(text) = 260;
-- troparia 37018 [algorithmic-yy2tt] coord-past: and followed
UPDATE troparia SET text = replace(text, 'followed', 'follow')
 WHERE id = 37018 AND length(text) = 377 AND instr(text, 'followed') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 37018', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 37018 after', 1, count(*) FROM troparia WHERE id = 37018 AND length(text) = 375;
-- troparia 37032 [algorithmic-yy2tt] coord-past: and lived
UPDATE troparia SET text = replace(text, 'and lived a', 'and live a')
 WHERE id = 37032 AND length(text) = 255 AND instr(text, 'and lived a') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 37032', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 37032 after', 1, count(*) FROM troparia WHERE id = 37032 AND length(text) = 254;
-- troparia 37036 [algorithmic-yy2tt] coord-past: and quenched; coord-past: and became; coord-past: and adorned; coord-past: and found
UPDATE troparia SET text = replace(replace(replace(replace(text, 'quenched', 'quench'), ' became ', ' become '), ' adorned ', ' adorn '), 'worthily found Christ', 'worthily find Christ')
 WHERE id = 37036 AND length(text) = 279 AND instr(text, 'quenched') > 0 AND instr(text, ' became ') > 0 AND instr(text, ' adorned ') > 0 AND instr(text, 'worthily found Christ') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 37036', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 37036 after', 1, count(*) FROM troparia WHERE id = 37036 AND length(text) = 274;
-- troparia 37038 [algorithmic-yy2tt] coord-past: and quenched; coord-past: and became; coord-past: and adorned; coord-past: and found
UPDATE troparia SET text = replace(replace(replace(replace(text, 'quenched', 'quench'), ' became ', ' become '), ' adorned ', ' adorn '), 'worthily found Christ', 'worthily find Christ')
 WHERE id = 37038 AND length(text) = 279 AND instr(text, 'quenched') > 0 AND instr(text, ' became ') > 0 AND instr(text, ' adorned ') > 0 AND instr(text, 'worthily found Christ') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 37038', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 37038 after', 1, count(*) FROM troparia WHERE id = 37038 AND length(text) = 274;
-- troparia 37053 [algorithmic-yy2tt] coord-past: and shone
UPDATE troparia SET text = replace(text, 'and shone forth', 'and shine forth')
 WHERE id = 37053 AND length(text) = 253 AND instr(text, 'and shone forth') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 37053', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 37053 after', 1, count(*) FROM troparia WHERE id = 37053 AND length(text) = 253;
-- troparia 37054 [algorithmic-yy2tt] object: found thou
UPDATE troparia SET text = replace(text, 'found thou to', 'found thee to')
 WHERE id = 37054 AND length(text) = 273 AND instr(text, 'found thou to') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 37054', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 37054 after', 1, count(*) FROM troparia WHERE id = 37054 AND length(text) = 273;
-- troparia 37055 [algorithmic-yy2tt] coord-past: and adorned
UPDATE troparia SET text = replace(text, ' adorned ', ' adorn ')
 WHERE id = 37055 AND length(text) = 256 AND instr(text, ' adorned ') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 37055', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 37055 after', 1, count(*) FROM troparia WHERE id = 37055 AND length(text) = 254;
-- troparia 37078 [algorithmic-yy2tt] who-agree: have
UPDATE troparia SET text = replace(text, 'who have not', 'who hast not')
 WHERE id = 37078 AND length(text) = 323 AND instr(text, 'who have not') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 37078', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 37078 after', 1, count(*) FROM troparia WHERE id = 37078 AND length(text) = 323;
-- troparia 37082 [algorithmic-yy2tt] present: thou protect
UPDATE troparia SET text = replace(text, ' protect ', ' protectest ')
 WHERE id = 37082 AND length(text) = 321 AND instr(text, ' protect ') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 37082', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 37082 after', 1, count(*) FROM troparia WHERE id = 37082 AND length(text) = 324;
-- troparia 37083 [algorithmic-yy2tt] obj-after-have: have thou
UPDATE troparia SET text = replace(text, 'have thou as', 'have thee as')
 WHERE id = 37083 AND length(text) = 358 AND instr(text, 'have thou as') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 37083', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 37083 after', 1, count(*) FROM troparia WHERE id = 37083 AND length(text) = 358;
-- troparia 37085 [algorithmic-yy2tt] coord-past: and showed
UPDATE troparia SET text = replace(text, ' showed ', ' show ')
 WHERE id = 37085 AND length(text) = 345 AND instr(text, ' showed ') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 37085', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 37085 after', 1, count(*) FROM troparia WHERE id = 37085 AND length(text) = 343;
-- troparia 37099 [algorithmic-yy2tt] coord-past: and finished
UPDATE troparia SET text = replace(text, 'finished', 'finish')
 WHERE id = 37099 AND length(text) = 320 AND instr(text, 'finished') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 37099', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 37099 after', 1, count(*) FROM troparia WHERE id = 37099 AND length(text) = 318;
-- troparia 37101 [algorithmic-yy2tt] coord-past: and followed
UPDATE troparia SET text = replace(text, 'followed', 'follow')
 WHERE id = 37101 AND length(text) = 309 AND instr(text, 'followed') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 37101', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 37101 after', 1, count(*) FROM troparia WHERE id = 37101 AND length(text) = 307;
-- troparia 37109 [algorithmic-yy2tt] past: Thou sprang
UPDATE troparia SET text = replace(text, ' sprang ', ' didst spring ')
 WHERE id = 37109 AND length(text) = 303 AND instr(text, ' sprang ') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 37109', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 37109 after', 1, count(*) FROM troparia WHERE id = 37109 AND length(text) = 309;
-- troparia 37113 [algorithmic-yy2tt] coord-past: and followed
UPDATE troparia SET text = replace(text, 'followed', 'follow')
 WHERE id = 37113 AND length(text) = 316 AND instr(text, 'followed') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 37113', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 37113 after', 1, count(*) FROM troparia WHERE id = 37113 AND length(text) = 314;
-- troparia 37126 [algorithmic-yy2tt] coord-past: and brought
UPDATE troparia SET text = replace(text, ' brought ', ' bring ')
 WHERE id = 37126 AND length(text) = 308 AND instr(text, ' brought ') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 37126', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 37126 after', 1, count(*) FROM troparia WHERE id = 37126 AND length(text) = 306;
-- troparia 37133 [algorithmic-yy2tt] present: thou offer
UPDATE troparia SET text = replace(text, 'thou offer thy', 'thou offerest thy')
 WHERE id = 37133 AND length(text) = 426 AND instr(text, 'thou offer thy') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 37133', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 37133 after', 1, count(*) FROM troparia WHERE id = 37133 AND length(text) = 429;
-- troparia 37148 [algorithmic-yy2tt] coord-past: and adorned
UPDATE troparia SET text = replace(text, ' adorned ', ' adorn ')
 WHERE id = 37148 AND length(text) = 256 AND instr(text, ' adorned ') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 37148', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 37148 after', 1, count(*) FROM troparia WHERE id = 37148 AND length(text) = 254;
-- troparia 37158 [algorithmic-yy2tt] present: thou drive; who-agree: wipe; coord-present: and end
UPDATE troparia SET text = replace(replace(replace(text, 'who wipe away', 'who wipest away'), 'thou drive away', 'thou drivest away'), 'and end the', 'and endest the')
 WHERE id = 37158 AND length(text) = 274 AND instr(text, 'who wipe away') > 0 AND instr(text, 'thou drive away') > 0 AND instr(text, 'and end the') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 37158', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 37158 after', 1, count(*) FROM troparia WHERE id = 37158 AND length(text) = 281;
-- troparia 37163 [algorithmic-yy2tt] past: thou slew
UPDATE troparia SET text = replace(text, 'thou slew the', 'thou didst slay the')
 WHERE id = 37163 AND length(text) = 263 AND instr(text, 'thou slew the') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 37163', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 37163 after', 1, count(*) FROM troparia WHERE id = 37163 AND length(text) = 269;
-- troparia 37164 [algorithmic-yy2tt] coord-past: and followed
UPDATE troparia SET text = replace(text, 'followed', 'follow')
 WHERE id = 37164 AND length(text) = 326 AND instr(text, 'followed') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 37164', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 37164 after', 1, count(*) FROM troparia WHERE id = 37164 AND length(text) = 324;
-- troparia 37168 [algorithmic-yy2tt] coord-past: and established
UPDATE troparia SET text = replace(text, 'established', 'establish')
 WHERE id = 37168 AND length(text) = 548 AND instr(text, 'established') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 37168', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 37168 after', 1, count(*) FROM troparia WHERE id = 37168 AND length(text) = 546;
-- troparia 37171 [algorithmic-yy2tt] coord-past: and distributed
UPDATE troparia SET text = replace(text, 'distributed', 'distribute')
 WHERE id = 37171 AND length(text) = 242 AND instr(text, 'distributed') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 37171', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 37171 after', 1, count(*) FROM troparia WHERE id = 37171 AND length(text) = 241;
-- troparia 37174 [algorithmic-yy2tt] present: thou teach
UPDATE troparia SET text = replace(text, 'thou teach all', 'thou teachest all')
 WHERE id = 37174 AND length(text) = 205 AND instr(text, 'thou teach all') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 37174', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 37174 after', 1, count(*) FROM troparia WHERE id = 37174 AND length(text) = 208;
-- troparia 37180 [algorithmic-yy2tt] present: thou rouse
UPDATE troparia SET text = replace(text, 'thou rouse the', 'thou rousest the')
 WHERE id = 37180 AND length(text) = 204 AND instr(text, 'thou rouse the') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 37180', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 37180 after', 1, count(*) FROM troparia WHERE id = 37180 AND length(text) = 206;
-- troparia 37207 [algorithmic-yy2tt] present: thou pour; coord-present: and grant
UPDATE troparia SET text = replace(replace(text, 'thou pour forth', 'thou pourest forth'), 'and grant healing', 'and grantest healing')
 WHERE id = 37207 AND length(text) = 260 AND instr(text, 'thou pour forth') > 0 AND instr(text, 'and grant healing') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 37207', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 37207 after', 1, count(*) FROM troparia WHERE id = 37207 AND length(text) = 266;
-- troparia 37215 [algorithmic-yy2tt] present: Thou glorify
UPDATE troparia SET text = replace(text, ' glorify ', ' glorifiest ')
 WHERE id = 37215 AND length(text) = 253 AND instr(text, ' glorify ') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 37215', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 37215 after', 1, count(*) FROM troparia WHERE id = 37215 AND length(text) = 256;
-- troparia 37226 [algorithmic-yy2tt] coord-copula: and stood
UPDATE troparia SET text = replace(text, 'and stood before', 'and didst stand before')
 WHERE id = 37226 AND length(text) = 378 AND instr(text, 'and stood before') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 37226', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 37226 after', 1, count(*) FROM troparia WHERE id = 37226 AND length(text) = 384;
-- troparia 37239 [algorithmic-yy2tt] present: Thou shower; coord-past: and flew; coord-past: and appeared
UPDATE troparia SET text = replace(replace(replace(text, 'and flew on', 'and fly on'), 'appeared', 'appear'), ' shower ', ' showerest ')
 WHERE id = 37239 AND length(text) = 416 AND instr(text, 'and flew on') > 0 AND instr(text, 'appeared') > 0 AND instr(text, ' shower ') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 37239', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 37239 after', 1, count(*) FROM troparia WHERE id = 37239 AND length(text) = 416;
-- troparia 37242 [algorithmic-yy2tt] stem: \bdidst (\w+ly )?blesse\b
UPDATE troparia SET text = replace(text, ' blesse ', ' bless ')
 WHERE id = 37242 AND length(text) = 239 AND instr(text, ' blesse ') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 37242', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 37242 after', 1, count(*) FROM troparia WHERE id = 37242 AND length(text) = 238;
-- troparia 37244 [algorithmic-yy2tt] stem: \bdidst (\w+ly )?blesse\b
UPDATE troparia SET text = replace(text, ' blesse ', ' bless ')
 WHERE id = 37244 AND length(text) = 239 AND instr(text, ' blesse ') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 37244', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 37244 after', 1, count(*) FROM troparia WHERE id = 37244 AND length(text) = 238;
-- troparia 37259 [algorithmic-yy2tt] present: thou pour
UPDATE troparia SET text = replace(text, 'thou pour forth', 'thou pourest forth')
 WHERE id = 37259 AND length(text) = 471 AND instr(text, 'thou pour forth') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 37259', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 37259 after', 1, count(*) FROM troparia WHERE id = 37259 AND length(text) = 474;
-- troparia 37267 [algorithmic-yy2tt] stem: \bdidst (\w+ly )?blesse\b
UPDATE troparia SET text = replace(text, ' blesse ', ' bless ')
 WHERE id = 37267 AND length(text) = 239 AND instr(text, ' blesse ') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 37267', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 37267 after', 1, count(*) FROM troparia WHERE id = 37267 AND length(text) = 238;
-- troparia 37273 [algorithmic-yy2tt] coord-past: and followed
UPDATE troparia SET text = replace(text, 'followed', 'follow')
 WHERE id = 37273 AND length(text) = 328 AND instr(text, 'followed') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 37273', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 37273 after', 1, count(*) FROM troparia WHERE id = 37273 AND length(text) = 326;
-- troparia 37277 [algorithmic-yy2tt] object: Finding thou; oca: 2024-02-04.docx
UPDATE troparia SET text = 'Finding thee to be another morning star, O glorious one,
the Church is illumined by the brilliance of thy words.
She cries out to thee: “Rejoice, all-blessed and divinely-wise Isidore!”', source = 'oca-menaion'
 WHERE id = 37277 AND text = 'Finding thou to be another morning star, O glorious one,
the Church is illumined by the brilliance of thy words,
and she cries out to thee: "Rejoice, most blessed and godly-minded Isidore."';
INSERT INTO _guard_tt_grammar VALUES ('troparia 37277', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 37277 after', 1, count(*) FROM troparia WHERE id = 37277 AND length(text) = 185;
-- troparia 37281 [algorithmic-yy2tt] stem: \bdidst (\w+ly )?blesse\b
UPDATE troparia SET text = replace(text, ' blesse ', ' bless ')
 WHERE id = 37281 AND length(text) = 239 AND instr(text, ' blesse ') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 37281', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 37281 after', 1, count(*) FROM troparia WHERE id = 37281 AND length(text) = 238;
-- troparia 37291 [algorithmic-yy2tt] stem: \bdidst (\w+ly )?blesse\b
UPDATE troparia SET text = replace(text, ' blesse ', ' bless ')
 WHERE id = 37291 AND length(text) = 239 AND instr(text, ' blesse ') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 37291', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 37291 after', 1, count(*) FROM troparia WHERE id = 37291 AND length(text) = 238;
-- troparia 37309 [algorithmic-yy2tt] stem: \bdidst (\w+ly )?blesse\b
UPDATE troparia SET text = replace(text, ' blesse ', ' bless ')
 WHERE id = 37309 AND length(text) = 239 AND instr(text, ' blesse ') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 37309', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 37309 after', 1, count(*) FROM troparia WHERE id = 37309 AND length(text) = 238;
-- troparia 37313 [algorithmic-yy2tt] coord-past-didst: and cast
UPDATE troparia SET text = replace(text, 'and cast ', 'and didst cast ')
 WHERE id = 37313 AND length(text) = 315 AND instr(text, 'and cast ') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 37313', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 37313 after', 1, count(*) FROM troparia WHERE id = 37313 AND length(text) = 321;
-- troparia 37315 [algorithmic-yy2tt] object: guiding thou
UPDATE troparia SET text = replace(text, 'guiding thou, O', 'guiding thee, O')
 WHERE id = 37315 AND length(text) = 317 AND instr(text, 'guiding thou, O') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 37315', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 37315 after', 1, count(*) FROM troparia WHERE id = 37315 AND length(text) = 317;
-- troparia 37317 [algorithmic-yy2tt] stem: \bdidst (\w+ly )?blesse\b
UPDATE troparia SET text = replace(text, ' blesse ', ' bless ')
 WHERE id = 37317 AND length(text) = 239 AND instr(text, ' blesse ') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 37317', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 37317 after', 1, count(*) FROM troparia WHERE id = 37317 AND length(text) = 238;
-- troparia 37319 [algorithmic-yy2tt] coord-past: and bore
UPDATE troparia SET text = replace(text, 'and bore it', 'and bear it')
 WHERE id = 37319 AND length(text) = 385 AND instr(text, 'and bore it') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 37319', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 37319 after', 1, count(*) FROM troparia WHERE id = 37319 AND length(text) = 385;
-- troparia 37321 [algorithmic-yy2tt] present: thou pray
UPDATE troparia SET text = replace(text, 'unceasingly pray to', 'unceasingly prayest to')
 WHERE id = 37321 AND length(text) = 202 AND instr(text, 'unceasingly pray to') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 37321', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 37321 after', 1, count(*) FROM troparia WHERE id = 37321 AND length(text) = 205;
-- troparia 37330 [algorithmic-yy2tt] stem: \bdidst (\w+ly )?blesse\b
UPDATE troparia SET text = replace(text, ' blesse ', ' bless ')
 WHERE id = 37330 AND length(text) = 239 AND instr(text, ' blesse ') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 37330', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 37330 after', 1, count(*) FROM troparia WHERE id = 37330 AND length(text) = 238;
-- troparia 37342 [algorithmic-yy2tt] coord-past: and enlightened
UPDATE troparia SET text = replace(text, 'enlightened', 'enlighten')
 WHERE id = 37342 AND length(text) = 169 AND instr(text, 'enlightened') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 37342', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 37342 after', 1, count(*) FROM troparia WHERE id = 37342 AND length(text) = 167;
-- troparia 37352 [algorithmic-yy2tt] present: thou intercede
UPDATE troparia SET text = replace(text, 'intercede', 'intercedest')
 WHERE id = 37352 AND length(text) = 182 AND instr(text, 'intercede') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 37352', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 37352 after', 1, count(*) FROM troparia WHERE id = 37352 AND length(text) = 184;
-- troparia 37355 [algorithmic-yy2tt] present: thou make; present: thou demonstrate
UPDATE troparia SET text = replace(replace(text, 'thou make the', 'thou makest the'), 'demonstrate', 'demonstratest')
 WHERE id = 37355 AND length(text) = 353 AND instr(text, 'thou make the') > 0 AND instr(text, 'demonstrate') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 37355', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 37355 after', 1, count(*) FROM troparia WHERE id = 37355 AND length(text) = 357;
-- troparia 37359 [algorithmic-yy2tt] coord-past: and followed
UPDATE troparia SET text = replace(text, 'followed', 'follow')
 WHERE id = 37359 AND length(text) = 334 AND instr(text, 'followed') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 37359', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 37359 after', 1, count(*) FROM troparia WHERE id = 37359 AND length(text) = 332;
-- troparia 37364 [algorithmic-yy2tt] coord-past: and followed
UPDATE troparia SET text = replace(text, 'followed', 'follow')
 WHERE id = 37364 AND length(text) = 307 AND instr(text, 'followed') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 37364', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 37364 after', 1, count(*) FROM troparia WHERE id = 37364 AND length(text) = 305;
-- troparia 37368 [algorithmic-yy2tt] past: thou slew
UPDATE troparia SET text = replace(text, 'thou slew the', 'thou didst slay the')
 WHERE id = 37368 AND length(text) = 265 AND instr(text, 'thou slew the') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 37368', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 37368 after', 1, count(*) FROM troparia WHERE id = 37368 AND length(text) = 271;
-- troparia 37377 [algorithmic-yy2tt] past: thou slew
UPDATE troparia SET text = replace(text, 'thou slew the', 'thou didst slay the')
 WHERE id = 37377 AND length(text) = 262 AND instr(text, 'thou slew the') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 37377', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 37377 after', 1, count(*) FROM troparia WHERE id = 37377 AND length(text) = 268;
-- troparia 37380 [algorithmic-yy2tt] present: thou dispense
UPDATE troparia SET text = replace(text, 'dispense', 'dispensest')
 WHERE id = 37380 AND length(text) = 313 AND instr(text, 'dispense') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 37380', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 37380 after', 1, count(*) FROM troparia WHERE id = 37380 AND length(text) = 315;
-- troparia 37387 [algorithmic-yy2tt] coord-past: and checked
UPDATE troparia SET text = replace(text, ' checked ', ' check ')
 WHERE id = 37387 AND length(text) = 254 AND instr(text, ' checked ') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 37387', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 37387 after', 1, count(*) FROM troparia WHERE id = 37387 AND length(text) = 252;
-- troparia 37390 [algorithmic-yy2tt] present: Thou order; coord-present: and give
UPDATE troparia SET text = replace(replace(text, 'mercifully order all', 'mercifully orderest all'), 'and give that', 'and givest that')
 WHERE id = 37390 AND length(text) = 263 AND instr(text, 'mercifully order all') > 0 AND instr(text, 'and give that') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 37390', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 37390 after', 1, count(*) FROM troparia WHERE id = 37390 AND length(text) = 268;
-- troparia 37391 [algorithmic-yy2tt] object: revealing thou
UPDATE troparia SET text = replace(text, 'revealing thou, O', 'revealing thee, O')
 WHERE id = 37391 AND length(text) = 225 AND instr(text, 'revealing thou, O') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 37391', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 37391 after', 1, count(*) FROM troparia WHERE id = 37391 AND length(text) = 225;
-- troparia 37394 [algorithmic-yy2tt] stem: \bdidst (\w+ly )?repuls\b
UPDATE troparia SET text = replace(text, ' repuls ', ' repulse ')
 WHERE id = 37394 AND length(text) = 225 AND instr(text, ' repuls ') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 37394', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 37394 after', 1, count(*) FROM troparia WHERE id = 37394 AND length(text) = 226;
-- troparia 37405 [algorithmic-yy2tt] coord-past: and followed
UPDATE troparia SET text = replace(text, 'followed', 'follow')
 WHERE id = 37405 AND length(text) = 309 AND instr(text, 'followed') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 37405', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 37405 after', 1, count(*) FROM troparia WHERE id = 37405 AND length(text) = 307;
-- troparia 37407 [algorithmic-yy2tt] present: thou possess
UPDATE troparia SET text = replace(text, ' possess ', ' possessest ')
 WHERE id = 37407 AND length(text) = 255 AND instr(text, ' possess ') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 37407', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 37407 after', 1, count(*) FROM troparia WHERE id = 37407 AND length(text) = 258;
-- troparia 37411 [algorithmic-yy2tt] present: thou intercede
UPDATE troparia SET text = replace(text, 'intercede', 'intercedest')
 WHERE id = 37411 AND length(text) = 294 AND instr(text, 'intercede') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 37411', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 37411 after', 1, count(*) FROM troparia WHERE id = 37411 AND length(text) = 296;
-- troparia 37418 [algorithmic-yy2tt] stem: \bdidst (\w+ly )?suppresse\b
UPDATE troparia SET text = replace(text, 'suppresse', 'suppress')
 WHERE id = 37418 AND length(text) = 390 AND instr(text, 'suppresse') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 37418', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 37418 after', 1, count(*) FROM troparia WHERE id = 37418 AND length(text) = 389;
-- troparia 37440 [algorithmic-yy2tt] coord-past: and became
UPDATE troparia SET text = replace(text, ' became ', ' become ')
 WHERE id = 37440 AND length(text) = 273 AND instr(text, ' became ') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 37440', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 37440 after', 1, count(*) FROM troparia WHERE id = 37440 AND length(text) = 273;
-- troparia 37449 [algorithmic-yy2tt] coord-past: and followed
UPDATE troparia SET text = replace(text, 'followed', 'follow')
 WHERE id = 37449 AND length(text) = 308 AND instr(text, 'followed') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 37449', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 37449 after', 1, count(*) FROM troparia WHERE id = 37449 AND length(text) = 306;
-- troparia 37457 [algorithmic-yy2tt] object: offer thou; object: for thou
UPDATE troparia SET text = replace(replace(text, 'offer thou their', 'offer thee their'), 'for thou.
Save', 'for thee.
Save')
 WHERE id = 37457 AND length(text) = 374 AND instr(text, 'offer thou their') > 0 AND instr(text, 'for thou.
Save') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 37457', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 37457 after', 1, count(*) FROM troparia WHERE id = 37457 AND length(text) = 374;
-- troparia 37465 [algorithmic-yy2tt] present: Thou order; coord-present: and give
UPDATE troparia SET text = replace(replace(text, 'mercifully order all', 'mercifully orderest all'), 'and give that', 'and givest that')
 WHERE id = 37465 AND length(text) = 263 AND instr(text, 'mercifully order all') > 0 AND instr(text, 'and give that') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 37465', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 37465 after', 1, count(*) FROM troparia WHERE id = 37465 AND length(text) = 268;
-- troparia 37472 [algorithmic-yy2tt] present: thou appear
UPDATE troparia SET text = replace(text, ' appear ', ' appearest ')
 WHERE id = 37472 AND length(text) = 364 AND instr(text, ' appear ') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 37472', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 37472 after', 1, count(*) FROM troparia WHERE id = 37472 AND length(text) = 367;
-- troparia 37480 [algorithmic-yy2tt] coord-past: and followed
UPDATE troparia SET text = replace(text, 'followed', 'follow')
 WHERE id = 37480 AND length(text) = 305 AND instr(text, 'followed') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 37480', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 37480 after', 1, count(*) FROM troparia WHERE id = 37480 AND length(text) = 303;
-- troparia 37491 [algorithmic-yy2tt] present: Thou preach
UPDATE troparia SET text = replace(text, ' preach ', ' preachest ')
 WHERE id = 37491 AND length(text) = 175 AND instr(text, ' preach ') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 37491', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 37491 after', 1, count(*) FROM troparia WHERE id = 37491 AND length(text) = 178;
-- troparia 37494 [algorithmic-yy2tt] coord-past: and taught
UPDATE troparia SET text = replace(text, ' taught ', ' teach ')
 WHERE id = 37494 AND length(text) = 240 AND instr(text, ' taught ') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 37494', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 37494 after', 1, count(*) FROM troparia WHERE id = 37494 AND length(text) = 239;
-- troparia 37495 [algorithmic-yy2tt] coord-past: and became
UPDATE troparia SET text = replace(text, ' became ', ' become ')
 WHERE id = 37495 AND length(text) = 259 AND instr(text, ' became ') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 37495', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 37495 after', 1, count(*) FROM troparia WHERE id = 37495 AND length(text) = 259;
-- troparia 37501 [algorithmic-yy2tt] present: thou serve; coord-copula: and shone
UPDATE troparia SET text = replace(replace(text, 'and shone forth', 'and didst shine forth'), 'always serve Christ,', 'always servest Christ,')
 WHERE id = 37501 AND length(text) = 280 AND instr(text, 'and shone forth') > 0 AND instr(text, 'always serve Christ,') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 37501', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 37501 after', 1, count(*) FROM troparia WHERE id = 37501 AND length(text) = 288;
-- troparia 37504 [algorithmic-yy2tt] coord-past: and confirmed
UPDATE troparia SET text = replace(text, 'confirmed', 'confirm')
 WHERE id = 37504 AND length(text) = 275 AND instr(text, 'confirmed') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 37504', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 37504 after', 1, count(*) FROM troparia WHERE id = 37504 AND length(text) = 273;
-- troparia 37513 [algorithmic-yy2tt] object: turning thou
UPDATE troparia SET text = replace(text, 'turning thou toward', 'turning thee toward')
 WHERE id = 37513 AND length(text) = 317 AND instr(text, 'turning thou toward') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 37513', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 37513 after', 1, count(*) FROM troparia WHERE id = 37513 AND length(text) = 317;
-- troparia 37523 [algorithmic-yy2tt] coord-past: and brought
UPDATE troparia SET text = replace(text, ' brought ', ' bring ')
 WHERE id = 37523 AND length(text) = 316 AND instr(text, ' brought ') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 37523', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 37523 after', 1, count(*) FROM troparia WHERE id = 37523 AND length(text) = 314;
-- troparia 37544 [algorithmic-yy2tt] present: thou shelter
UPDATE troparia SET text = replace(text, ' shelter ', ' shelterest ')
 WHERE id = 37544 AND length(text) = 448 AND instr(text, ' shelter ') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 37544', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 37544 after', 1, count(*) FROM troparia WHERE id = 37544 AND length(text) = 451;
-- troparia 37545 [algorithmic-yy2tt] object: serves thou
UPDATE troparia SET text = replace(text, 'serves thou reverently,', 'serves thee reverently,')
 WHERE id = 37545 AND length(text) = 355 AND instr(text, 'serves thou reverently,') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 37545', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 37545 after', 1, count(*) FROM troparia WHERE id = 37545 AND length(text) = 355;
-- troparia 37552 [algorithmic-yy2tt] present: thou pour
UPDATE troparia SET text = replace(text, 'thou pour forth', 'thou pourest forth')
 WHERE id = 37552 AND length(text) = 449 AND instr(text, 'thou pour forth') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 37552', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 37552 after', 1, count(*) FROM troparia WHERE id = 37552 AND length(text) = 452;
-- troparia 37562 [algorithmic-yy2tt] past-ed: thou vanquished
UPDATE troparia SET text = replace(text, 'completely vanquished', 'didst completely vanquish')
 WHERE id = 37562 AND length(text) = 305 AND instr(text, 'completely vanquished') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 37562', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 37562 after', 1, count(*) FROM troparia WHERE id = 37562 AND length(text) = 309;
-- troparia 37563 [algorithmic-yy2tt] coord-past: and followed
UPDATE troparia SET text = replace(text, 'followed', 'follow')
 WHERE id = 37563 AND length(text) = 327 AND instr(text, 'followed') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 37563', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 37563 after', 1, count(*) FROM troparia WHERE id = 37563 AND length(text) = 325;
-- troparia 37570 [algorithmic-yy2tt] inverted-aux: did thou; coord-past: and forsook; coord-past: and preserved; manual: neither didst thou lovest
UPDATE troparia SET text = replace(replace(replace(text, ' forsook ', ' forsake '), 'did thou lovest', 'didst thou love'), 'preserved', 'preserve')
 WHERE id = 37570 AND length(text) = 515 AND instr(text, ' forsook ') > 0 AND instr(text, 'did thou lovest') > 0 AND instr(text, 'preserved') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 37570', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 37570 after', 1, count(*) FROM troparia WHERE id = 37570 AND length(text) = 514;
-- troparia 37577 [algorithmic-yy2tt] coord-past: and quenched
UPDATE troparia SET text = replace(text, 'quenched', 'quench')
 WHERE id = 37577 AND length(text) = 333 AND instr(text, 'quenched') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 37577', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 37577 after', 1, count(*) FROM troparia WHERE id = 37577 AND length(text) = 331;
-- troparia 37587 [algorithmic-yy2tt] coord-past: and followed
UPDATE troparia SET text = replace(text, 'followed', 'follow')
 WHERE id = 37587 AND length(text) = 305 AND instr(text, 'followed') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 37587', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 37587 after', 1, count(*) FROM troparia WHERE id = 37587 AND length(text) = 303;
-- troparia 37602 [algorithmic-yy2tt] present: Thou order; coord-present: and give
UPDATE troparia SET text = replace(replace(text, 'mercifully order all', 'mercifully orderest all'), 'and give that', 'and givest that')
 WHERE id = 37602 AND length(text) = 263 AND instr(text, 'mercifully order all') > 0 AND instr(text, 'and give that') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 37602', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 37602 after', 1, count(*) FROM troparia WHERE id = 37602 AND length(text) = 268;
-- troparia 37642 [algorithmic-yy2tt] object: revere thou
UPDATE troparia SET text = replace(text, 'revere thou with', 'revere thee with')
 WHERE id = 37642 AND length(text) = 288 AND instr(text, 'revere thou with') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 37642', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 37642 after', 1, count(*) FROM troparia WHERE id = 37642 AND length(text) = 288;
-- troparia 37645 [algorithmic-yy2tt] coord-past: and established; coord-past: and instructed
UPDATE troparia SET text = replace(replace(text, 'established', 'establish'), 'instructed', 'instruct')
 WHERE id = 37645 AND length(text) = 382 AND instr(text, 'established') > 0 AND instr(text, 'instructed') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 37645', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 37645 after', 1, count(*) FROM troparia WHERE id = 37645 AND length(text) = 378;
-- troparia 37651 [algorithmic-yy2tt] coord-present: and dance
UPDATE troparia SET text = replace(text, 'and dance with', 'and dancest with')
 WHERE id = 37651 AND length(text) = 260 AND instr(text, 'and dance with') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 37651', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 37651 after', 1, count(*) FROM troparia WHERE id = 37651 AND length(text) = 262;
-- troparia 37663 [algorithmic-yy2tt] past: Thou laid
UPDATE troparia SET text = replace(text, 'Thou laid down', 'Thou didst lay down')
 WHERE id = 37663 AND length(text) = 214 AND instr(text, 'Thou laid down') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 37663', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 37663 after', 1, count(*) FROM troparia WHERE id = 37663 AND length(text) = 219;
-- troparia 37667 [algorithmic-yy2tt] present: Thou order; coord-present: and give
UPDATE troparia SET text = replace(replace(text, 'mercifully order all', 'mercifully orderest all'), 'and give that', 'and givest that')
 WHERE id = 37667 AND length(text) = 263 AND instr(text, 'mercifully order all') > 0 AND instr(text, 'and give that') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 37667', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 37667 after', 1, count(*) FROM troparia WHERE id = 37667 AND length(text) = 268;
-- troparia 37670 [algorithmic-yy2tt] coord-past: and preserved
UPDATE troparia SET text = replace(text, 'preserved', 'preserve')
 WHERE id = 37670 AND length(text) = 240 AND instr(text, 'preserved') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 37670', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 37670 after', 1, count(*) FROM troparia WHERE id = 37670 AND length(text) = 239;
-- troparia 37674 [algorithmic-yy2tt] coord-past: and became; manual: the name that thee bear
UPDATE troparia SET text = replace(replace(text, 'thee bear;', 'thou bearest;'), ' became ', ' become ')
 WHERE id = 37674 AND length(text) = 394 AND instr(text, 'thee bear;') > 0 AND instr(text, ' became ') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 37674', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 37674 after', 1, count(*) FROM troparia WHERE id = 37674 AND length(text) = 397;
-- troparia 37705 [algorithmic-yy2tt] present: Thou appear; coord-past-didst: and delighted; coord-past: and received
UPDATE troparia SET text = replace(replace(replace(text, 'delighted', 'didst delight'), 'received', 'receive'), ' appear ', ' appearest ')
 WHERE id = 37705 AND length(text) = 259 AND instr(text, 'delighted') > 0 AND instr(text, 'received') > 0 AND instr(text, ' appear ') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 37705', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 37705 after', 1, count(*) FROM troparia WHERE id = 37705 AND length(text) = 265;
-- troparia 37708 [algorithmic-yy2tt] stem: \bdidst (\w+ly )?presid\b
UPDATE troparia SET text = replace(text, ' presid ', ' preside ')
 WHERE id = 37708 AND length(text) = 397 AND instr(text, ' presid ') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 37708', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 37708 after', 1, count(*) FROM troparia WHERE id = 37708 AND length(text) = 398;
-- troparia 37711 [algorithmic-yy2tt] object: offering thou
UPDATE troparia SET text = replace(text, 'offering thou as', 'offering thee as')
 WHERE id = 37711 AND length(text) = 277 AND instr(text, 'offering thou as') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 37711', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 37711 after', 1, count(*) FROM troparia WHERE id = 37711 AND length(text) = 277;
-- troparia 37721 [algorithmic-yy2tt] present: thou stand; coord-copula: and served
UPDATE troparia SET text = replace(replace(text, ' served ', ' didst serve '), ' stand.
', ' standest.
')
 WHERE id = 37721 AND length(text) = 339 AND instr(text, ' served ') > 0 AND instr(text, ' stand.
') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 37721', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 37721 after', 1, count(*) FROM troparia WHERE id = 37721 AND length(text) = 347;
-- troparia 37722 [algorithmic-yy2tt] coord-past: and gave
UPDATE troparia SET text = replace(text, 'and gave it', 'and give it')
 WHERE id = 37722 AND length(text) = 325 AND instr(text, 'and gave it') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 37722', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 37722 after', 1, count(*) FROM troparia WHERE id = 37722 AND length(text) = 325;
-- troparia 37724 [algorithmic-yy2tt] present: thou pray
UPDATE troparia SET text = replace(text, 'now pray for', 'now prayest for')
 WHERE id = 37724 AND length(text) = 266 AND instr(text, 'now pray for') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 37724', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 37724 after', 1, count(*) FROM troparia WHERE id = 37724 AND length(text) = 269;
-- troparia 37730 [algorithmic-yy2tt] past: thou laid; coord-past: and took
UPDATE troparia SET text = replace(replace(text, 'thou laid aside', 'thou didst lay aside'), 'and took up', 'and take up')
 WHERE id = 37730 AND length(text) = 342 AND instr(text, 'thou laid aside') > 0 AND instr(text, 'and took up') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 37730', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 37730 after', 1, count(*) FROM troparia WHERE id = 37730 AND length(text) = 347;
-- troparia 37735 [algorithmic-yy2tt] present: Thou order; coord-present: and give
UPDATE troparia SET text = replace(replace(text, 'mercifully order all', 'mercifully orderest all'), 'and give that', 'and givest that')
 WHERE id = 37735 AND length(text) = 263 AND instr(text, 'mercifully order all') > 0 AND instr(text, 'and give that') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 37735', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 37735 after', 1, count(*) FROM troparia WHERE id = 37735 AND length(text) = 268;
-- troparia 37738 [algorithmic-yy2tt] past-ed: thou divided; coord-past: and confirmed
UPDATE troparia SET text = replace(replace(text, 'rightly divided', 'didst rightly divide'), 'confirmed', 'confirm')
 WHERE id = 37738 AND length(text) = 350 AND instr(text, 'rightly divided') > 0 AND instr(text, 'confirmed') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 37738', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 37738 after', 1, count(*) FROM troparia WHERE id = 37738 AND length(text) = 353;
-- troparia 37744 [algorithmic-yy2tt] coord-past: and received
UPDATE troparia SET text = replace(text, 'received', 'receive')
 WHERE id = 37744 AND length(text) = 222 AND instr(text, 'received') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 37744', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 37744 after', 1, count(*) FROM troparia WHERE id = 37744 AND length(text) = 221;
-- troparia 37749 [algorithmic-yy2tt] coord-past: and followed
UPDATE troparia SET text = replace(text, 'followed', 'follow')
 WHERE id = 37749 AND length(text) = 308 AND instr(text, 'followed') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 37749', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 37749 after', 1, count(*) FROM troparia WHERE id = 37749 AND length(text) = 306;
-- troparia 37755 [algorithmic-yy2tt] coord-past: and followed
UPDATE troparia SET text = replace(text, 'followed', 'follow')
 WHERE id = 37755 AND length(text) = 303 AND instr(text, 'followed') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 37755', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 37755 after', 1, count(*) FROM troparia WHERE id = 37755 AND length(text) = 301;
-- troparia 37756 [algorithmic-yy2tt] present: thou pour
UPDATE troparia SET text = replace(text, 'thou pour forth', 'thou pourest forth')
 WHERE id = 37756 AND length(text) = 356 AND instr(text, 'thou pour forth') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 37756', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 37756 after', 1, count(*) FROM troparia WHERE id = 37756 AND length(text) = 359;
-- troparia 37769 [algorithmic-yy2tt] present: thou possess
UPDATE troparia SET text = replace(text, ' possess ', ' possessest ')
 WHERE id = 37769 AND length(text) = 237 AND instr(text, ' possess ') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 37769', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 37769 after', 1, count(*) FROM troparia WHERE id = 37769 AND length(text) = 240;
-- troparia 37773 [algorithmic-yy2tt] present: thou possess
UPDATE troparia SET text = replace(text, ' possess ', ' possessest ')
 WHERE id = 37773 AND length(text) = 240 AND instr(text, ' possess ') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 37773', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 37773 after', 1, count(*) FROM troparia WHERE id = 37773 AND length(text) = 243;
-- troparia 37787 [algorithmic-yy2tt] past-ed: thou proclaimed
UPDATE troparia SET text = replace(text, 'clearly proclaimed', 'didst clearly proclaim')
 WHERE id = 37787 AND length(text) = 210 AND instr(text, 'clearly proclaimed') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 37787', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 37787 after', 1, count(*) FROM troparia WHERE id = 37787 AND length(text) = 214;
-- troparia 37790 [algorithmic-yy2tt] present: thou possess
UPDATE troparia SET text = replace(text, ' possess ', ' possessest ')
 WHERE id = 37790 AND length(text) = 233 AND instr(text, ' possess ') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 37790', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 37790 after', 1, count(*) FROM troparia WHERE id = 37790 AND length(text) = 236;
-- troparia 37796 [algorithmic-yy2tt] coord-past: and followed
UPDATE troparia SET text = replace(text, 'followed', 'follow')
 WHERE id = 37796 AND length(text) = 309 AND instr(text, 'followed') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 37796', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 37796 after', 1, count(*) FROM troparia WHERE id = 37796 AND length(text) = 307;
-- troparia 37798 [algorithmic-yy2tt] present: thou make
UPDATE troparia SET text = replace(text, 'mystically make radiant', 'mystically makest radiant')
 WHERE id = 37798 AND length(text) = 179 AND instr(text, 'mystically make radiant') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 37798', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 37798 after', 1, count(*) FROM troparia WHERE id = 37798 AND length(text) = 181;
-- troparia 37799 [algorithmic-yy2tt] present: thou guide
UPDATE troparia SET text = replace(text, 'thou guide us', 'thou guidest us')
 WHERE id = 37799 AND length(text) = 251 AND instr(text, 'thou guide us') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 37799', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 37799 after', 1, count(*) FROM troparia WHERE id = 37799 AND length(text) = 253;
-- troparia 37803 [algorithmic-yy2tt] coord-past: and followed
UPDATE troparia SET text = replace(text, 'followed', 'follow')
 WHERE id = 37803 AND length(text) = 325 AND instr(text, 'followed') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 37803', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 37803 after', 1, count(*) FROM troparia WHERE id = 37803 AND length(text) = 323;
-- troparia 37805 [algorithmic-yy2tt] present: thou instruct
UPDATE troparia SET text = replace(text, 'instruct', 'instructest')
 WHERE id = 37805 AND length(text) = 159 AND instr(text, 'instruct') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 37805', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 37805 after', 1, count(*) FROM troparia WHERE id = 37805 AND length(text) = 162;
-- troparia 37806 [algorithmic-yy2tt] coord-past: and strengthened
UPDATE troparia SET text = replace(text, 'strengthened', 'strengthen')
 WHERE id = 37806 AND length(text) = 300 AND instr(text, 'strengthened') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 37806', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 37806 after', 1, count(*) FROM troparia WHERE id = 37806 AND length(text) = 298;
-- troparia 37842 [algorithmic-yy2tt] past: thou slew
UPDATE troparia SET text = replace(text, 'thou slew the', 'thou didst slay the')
 WHERE id = 37842 AND length(text) = 271 AND instr(text, 'thou slew the') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 37842', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 37842 after', 1, count(*) FROM troparia WHERE id = 37842 AND length(text) = 277;
-- troparia 37843 [algorithmic-yy2tt] coord-past: and followed
UPDATE troparia SET text = replace(text, 'followed', 'follow')
 WHERE id = 37843 AND length(text) = 334 AND instr(text, 'followed') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 37843', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 37843 after', 1, count(*) FROM troparia WHERE id = 37843 AND length(text) = 332;
-- troparia 37845 [algorithmic-yy2tt] coord-past: and gathered; coord-past: and received
UPDATE troparia SET text = replace(replace(text, 'gathered', 'gather'), 'received', 'receive')
 WHERE id = 37845 AND length(text) = 448 AND instr(text, 'gathered') > 0 AND instr(text, 'received') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 37845', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 37845 after', 1, count(*) FROM troparia WHERE id = 37845 AND length(text) = 445;
-- troparia 37850 [algorithmic-yy2tt] coord-past: and followed
UPDATE troparia SET text = replace(text, 'followed', 'follow')
 WHERE id = 37850 AND length(text) = 325 AND instr(text, 'followed') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 37850', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 37850 after', 1, count(*) FROM troparia WHERE id = 37850 AND length(text) = 323;
-- troparia 37855 [algorithmic-yy2tt] coord-past: and shone
UPDATE troparia SET text = replace(text, 'and shone forth', 'and shine forth')
 WHERE id = 37855 AND length(text) = 228 AND instr(text, 'and shone forth') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 37855', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 37855 after', 1, count(*) FROM troparia WHERE id = 37855 AND length(text) = 228;
-- troparia 37866 [algorithmic-yy2tt] coord-copula: and became
UPDATE troparia SET text = replace(text, ' became ', ' didst become ')
 WHERE id = 37866 AND length(text) = 257 AND instr(text, ' became ') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 37866', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 37866 after', 1, count(*) FROM troparia WHERE id = 37866 AND length(text) = 263;
-- troparia 37872 [algorithmic-yy2tt] present: thou confer
UPDATE troparia SET text = replace(text, ' confer ', ' conferrest ')
 WHERE id = 37872 AND length(text) = 278 AND instr(text, ' confer ') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 37872', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 37872 after', 1, count(*) FROM troparia WHERE id = 37872 AND length(text) = 282;
-- troparia 37900 [algorithmic-yy2tt] past: thou slew
UPDATE troparia SET text = replace(text, 'thou slew the', 'thou didst slay the')
 WHERE id = 37900 AND length(text) = 266 AND instr(text, 'thou slew the') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 37900', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 37900 after', 1, count(*) FROM troparia WHERE id = 37900 AND length(text) = 272;
-- troparia 37904 [algorithmic-yy2tt] inverted-aux: are Thou
UPDATE troparia SET text = replace(text, 'Holy, are Thou,', 'Holy, art Thou,')
 WHERE id = 37904 AND length(text) = 402 AND instr(text, 'Holy, are Thou,') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 37904', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 37904 after', 1, count(*) FROM troparia WHERE id = 37904 AND length(text) = 402;
-- troparia 37911 [algorithmic-yy2tt] past: thou slew
UPDATE troparia SET text = replace(text, 'thou slew the', 'thou didst slay the')
 WHERE id = 37911 AND length(text) = 266 AND instr(text, 'thou slew the') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 37911', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 37911 after', 1, count(*) FROM troparia WHERE id = 37911 AND length(text) = 272;
-- troparia 37915 [algorithmic-yy2tt] inverted-aux: are Thou
UPDATE troparia SET text = replace(text, 'Holy, are Thou,', 'Holy, art Thou,')
 WHERE id = 37915 AND length(text) = 402 AND instr(text, 'Holy, are Thou,') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 37915', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 37915 after', 1, count(*) FROM troparia WHERE id = 37915 AND length(text) = 402;
-- troparia 37930 [algorithmic-yy2tt] inverted-aux: are Thou
UPDATE troparia SET text = replace(text, 'Holy, are Thou,', 'Holy, art Thou,')
 WHERE id = 37930 AND length(text) = 402 AND instr(text, 'Holy, are Thou,') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 37930', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 37930 after', 1, count(*) FROM troparia WHERE id = 37930 AND length(text) = 402;
-- troparia 37937 [algorithmic-yy2tt] object: betrays Thou
UPDATE troparia SET text = replace(text, 'betrays Thou, the', 'betrays Thee, the')
 WHERE id = 37937 AND length(text) = 407 AND instr(text, 'betrays Thou, the') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 37937', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 37937 after', 1, count(*) FROM troparia WHERE id = 37937 AND length(text) = 407;
-- troparia 37940 [algorithmic-yy2tt] coord-past-didst: and cast; coord-aux: and have
UPDATE troparia SET text = replace(replace(text, 'and cast ', 'and didst cast '), 'and have attained', 'and hast attained')
 WHERE id = 37940 AND length(text) = 278 AND instr(text, 'and cast ') > 0 AND instr(text, 'and have attained') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 37940', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 37940 after', 1, count(*) FROM troparia WHERE id = 37940 AND length(text) = 284;
-- troparia 37942 [algorithmic-yy2tt] coord-past: and followed
UPDATE troparia SET text = replace(text, 'followed', 'follow')
 WHERE id = 37942 AND length(text) = 306 AND instr(text, 'followed') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 37942', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 37942 after', 1, count(*) FROM troparia WHERE id = 37942 AND length(text) = 304;
-- troparia 37965 [algorithmic-yy2tt] inverted-aux: do thou
UPDATE troparia SET text = replace(text, '"Why do thou', '"Why dost thou')
 WHERE id = 37965 AND length(text) = 356 AND instr(text, '"Why do thou') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 37965', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 37965 after', 1, count(*) FROM troparia WHERE id = 37965 AND length(text) = 358;
-- troparia 37971 [algorithmic-yy2tt] past-ed: Thou served; present: Thou cry; coord-past: and became
UPDATE troparia SET text = replace(replace(replace(text, 'royally served', 'didst royally serve'), ' became ', ' become '), 'Thou cry to', 'Thou criest to')
 WHERE id = 37971 AND length(text) = 206 AND instr(text, 'royally served') > 0 AND instr(text, ' became ') > 0 AND instr(text, 'Thou cry to') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 37971', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 37971 after', 1, count(*) FROM troparia WHERE id = 37971 AND length(text) = 214;
-- troparia 37972 [algorithmic-yy2tt] coord-past: and suffered
UPDATE troparia SET text = replace(text, 'suffered', 'suffer')
 WHERE id = 37972 AND length(text) = 210 AND instr(text, 'suffered') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 37972', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 37972 after', 1, count(*) FROM troparia WHERE id = 37972 AND length(text) = 208;
-- troparia 37992 [algorithmic-yy2tt] stem: \bdidst (\w+ly )?confesse\b
UPDATE troparia SET text = replace(text, 'confesse', 'confess')
 WHERE id = 37992 AND length(text) = 276 AND instr(text, 'confesse') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 37992', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 37992 after', 1, count(*) FROM troparia WHERE id = 37992 AND length(text) = 275;
-- troparia 37993 [algorithmic-yy2tt] present: thou possess
UPDATE troparia SET text = replace(text, ' possess ', ' possessest ')
 WHERE id = 37993 AND length(text) = 255 AND instr(text, ' possess ') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 37993', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 37993 after', 1, count(*) FROM troparia WHERE id = 37993 AND length(text) = 258;
-- troparia 38010 [algorithmic-yy2tt] coord-past: and followed
UPDATE troparia SET text = replace(text, 'followed', 'follow')
 WHERE id = 38010 AND length(text) = 310 AND instr(text, 'followed') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38010', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38010 after', 1, count(*) FROM troparia WHERE id = 38010 AND length(text) = 308;
-- troparia 38011 [algorithmic-yy2tt] object: offer thou
UPDATE troparia SET text = replace(text, 'offer thou prayers', 'offer thee prayers')
 WHERE id = 38011 AND length(text) = 338 AND instr(text, 'offer thou prayers') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38011', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38011 after', 1, count(*) FROM troparia WHERE id = 38011 AND length(text) = 338;
-- troparia 38015 [algorithmic-yy2tt] present: thou protect
UPDATE troparia SET text = replace(text, ' protect ', ' protectest ')
 WHERE id = 38015 AND length(text) = 321 AND instr(text, ' protect ') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38015', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38015 after', 1, count(*) FROM troparia WHERE id = 38015 AND length(text) = 324;
-- troparia 38016 [algorithmic-yy2tt] obj-after-have: have thou
UPDATE troparia SET text = replace(text, 'have thou as', 'have thee as')
 WHERE id = 38016 AND length(text) = 358 AND instr(text, 'have thou as') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38016', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38016 after', 1, count(*) FROM troparia WHERE id = 38016 AND length(text) = 358;
-- troparia 38018 [algorithmic-yy2tt] present: thou confer
UPDATE troparia SET text = replace(text, ' confer ', ' conferrest ')
 WHERE id = 38018 AND length(text) = 278 AND instr(text, ' confer ') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38018', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38018 after', 1, count(*) FROM troparia WHERE id = 38018 AND length(text) = 282;
-- troparia 38026 [algorithmic-yy2tt] object: seeing thou
UPDATE troparia SET text = replace(text, 'seeing thou struggle', 'seeing thee struggle')
 WHERE id = 38026 AND length(text) = 472 AND instr(text, 'seeing thou struggle') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38026', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38026 after', 1, count(*) FROM troparia WHERE id = 38026 AND length(text) = 472;
-- troparia 38029 [algorithmic-yy2tt] present: thou wish; present: thou cry
UPDATE troparia SET text = replace(replace(text, 'thou wish, thou', 'thou wishest, thou'), 'thou cry to', 'thou criest to')
 WHERE id = 38029 AND length(text) = 297 AND instr(text, 'thou wish, thou') > 0 AND instr(text, 'thou cry to') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38029', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38029 after', 1, count(*) FROM troparia WHERE id = 38029 AND length(text) = 303;
-- troparia 38032 [algorithmic-yy2tt] inverted-aux: do thou
UPDATE troparia SET text = replace(text, '"Why do thou', '"Why dost thou')
 WHERE id = 38032 AND length(text) = 356 AND instr(text, '"Why do thou') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38032', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38032 after', 1, count(*) FROM troparia WHERE id = 38032 AND length(text) = 358;
-- troparia 38040 [algorithmic-yy2tt] coord-past: and followed
UPDATE troparia SET text = replace(text, 'followed', 'follow')
 WHERE id = 38040 AND length(text) = 303 AND instr(text, 'followed') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38040', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38040 after', 1, count(*) FROM troparia WHERE id = 38040 AND length(text) = 301;
-- troparia 38043 [algorithmic-yy2tt] present: thou cry; coord-past-didst: and ran
UPDATE troparia SET text = replace(replace(text, 'and ran joyously', 'and didst run joyously'), 'thou cry out', 'thou criest out')
 WHERE id = 38043 AND length(text) = 282 AND instr(text, 'and ran joyously') > 0 AND instr(text, 'thou cry out') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38043', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38043 after', 1, count(*) FROM troparia WHERE id = 38043 AND length(text) = 291;
-- troparia 38044 [algorithmic-yy2tt] aux-agree: thou were
UPDATE troparia SET text = replace(text, 'thyself were a', 'thyself wast a')
 WHERE id = 38044 AND length(text) = 247 AND instr(text, 'thyself were a') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38044', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38044 after', 1, count(*) FROM troparia WHERE id = 38044 AND length(text) = 247;
-- troparia 38048 [algorithmic-yy2tt] coord-past: and followed
UPDATE troparia SET text = replace(text, 'followed', 'follow')
 WHERE id = 38048 AND length(text) = 311 AND instr(text, 'followed') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38048', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38048 after', 1, count(*) FROM troparia WHERE id = 38048 AND length(text) = 309;
-- troparia 38051 [algorithmic-yy2tt] stem: \bdidst (\w+ly )?impal\b
UPDATE troparia SET text = replace(text, 'didst impal hordes', 'didst impale hordes')
 WHERE id = 38051 AND length(text) = 204 AND instr(text, 'didst impal hordes') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38051', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38051 after', 1, count(*) FROM troparia WHERE id = 38051 AND length(text) = 205;
-- troparia 38052 [algorithmic-yy2tt] coord-past: and followed
UPDATE troparia SET text = replace(text, 'followed', 'follow')
 WHERE id = 38052 AND length(text) = 310 AND instr(text, 'followed') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38052', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38052 after', 1, count(*) FROM troparia WHERE id = 38052 AND length(text) = 308;
-- troparia 38059 [algorithmic-yy2tt] past: thou wove; coord-past-didst: and offered
UPDATE troparia SET text = replace(replace(text, 'thou wove a', 'thou didst weave a'), ' offered ', ' didst offer ')
 WHERE id = 38059 AND length(text) = 299 AND instr(text, 'thou wove a') > 0 AND instr(text, ' offered ') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38059', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38059 after', 1, count(*) FROM troparia WHERE id = 38059 AND length(text) = 310;
-- troparia 38065 [algorithmic-yy2tt] stem: \bdidst (\w+ly )?presid\b
UPDATE troparia SET text = replace(text, ' presid ', ' preside ')
 WHERE id = 38065 AND length(text) = 397 AND instr(text, ' presid ') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38065', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38065 after', 1, count(*) FROM troparia WHERE id = 38065 AND length(text) = 398;
-- troparia 38072 [algorithmic-yy2tt] object: found thou; object: venerate thou
UPDATE troparia SET text = replace(replace(text, 'found thou a', 'found thee a'), 'venerate thou and', 'venerate thee and')
 WHERE id = 38072 AND length(text) = 232 AND instr(text, 'found thou a') > 0 AND instr(text, 'venerate thou and') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38072', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38072 after', 1, count(*) FROM troparia WHERE id = 38072 AND length(text) = 232;
-- troparia 38073 [algorithmic-yy2tt] coord-past: and showed
UPDATE troparia SET text = replace(text, ' showed ', ' show ')
 WHERE id = 38073 AND length(text) = 342 AND instr(text, ' showed ') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38073', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38073 after', 1, count(*) FROM troparia WHERE id = 38073 AND length(text) = 340;
-- troparia 38084 [algorithmic-yy2tt] coord-past: and drove
UPDATE troparia SET text = replace(text, 'and drove away', 'and drive away')
 WHERE id = 38084 AND length(text) = 241 AND instr(text, 'and drove away') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38084', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38084 after', 1, count(*) FROM troparia WHERE id = 38084 AND length(text) = 241;
-- troparia 38086 [algorithmic-yy2tt] present: thou reap; present: thou obtain
UPDATE troparia SET text = replace(replace(text, 'thou reap with', 'thou reapest with'), ' obtain ', ' obtainest ')
 WHERE id = 38086 AND length(text) = 379 AND instr(text, 'thou reap with') > 0 AND instr(text, ' obtain ') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38086', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38086 after', 1, count(*) FROM troparia WHERE id = 38086 AND length(text) = 385;
-- troparia 38087 [algorithmic-yy2tt] present: thou obtain
UPDATE troparia SET text = replace(text, ' obtain ', ' obtainest ')
 WHERE id = 38087 AND length(text) = 309 AND instr(text, ' obtain ') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38087', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38087 after', 1, count(*) FROM troparia WHERE id = 38087 AND length(text) = 312;
-- troparia 38088 [algorithmic-yy2tt] present: thou intercede
UPDATE troparia SET text = replace(text, 'intercede', 'intercedest')
 WHERE id = 38088 AND length(text) = 299 AND instr(text, 'intercede') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38088', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38088 after', 1, count(*) FROM troparia WHERE id = 38088 AND length(text) = 301;
-- troparia 38104 [algorithmic-yy2tt] present: thou pour; present: thou purge
UPDATE troparia SET text = replace(replace(text, 'thou pour forth', 'thou pourest forth'), 'thou purge all', 'thou purgest all')
 WHERE id = 38104 AND length(text) = 302 AND instr(text, 'thou pour forth') > 0 AND instr(text, 'thou purge all') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38104', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38104 after', 1, count(*) FROM troparia WHERE id = 38104 AND length(text) = 307;
-- troparia 38105 [algorithmic-yy2tt] coord-past: and followed
UPDATE troparia SET text = replace(text, 'followed', 'follow')
 WHERE id = 38105 AND length(text) = 329 AND instr(text, 'followed') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38105', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38105 after', 1, count(*) FROM troparia WHERE id = 38105 AND length(text) = 327;
-- troparia 38108 [algorithmic-yy2tt] stem: \bdidst (\w+ly )?confesse\b
UPDATE troparia SET text = replace(text, 'confesse', 'confess')
 WHERE id = 38108 AND length(text) = 275 AND instr(text, 'confesse') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38108', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38108 after', 1, count(*) FROM troparia WHERE id = 38108 AND length(text) = 274;
-- troparia 38114 [algorithmic-yy2tt] coord-past: and gathered
UPDATE troparia SET text = replace(text, 'gathered', 'gather')
 WHERE id = 38114 AND length(text) = 242 AND instr(text, 'gathered') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38114', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38114 after', 1, count(*) FROM troparia WHERE id = 38114 AND length(text) = 240;
-- troparia 38115 [algorithmic-yy2tt] coord-past: and served
UPDATE troparia SET text = replace(text, ' served ', ' serve ')
 WHERE id = 38115 AND length(text) = 256 AND instr(text, ' served ') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38115', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38115 after', 1, count(*) FROM troparia WHERE id = 38115 AND length(text) = 255;
-- troparia 38126 [algorithmic-yy2tt] coord-present: and drive
UPDATE troparia SET text = replace(text, 'and drive away', 'and drivest away')
 WHERE id = 38126 AND length(text) = 431 AND instr(text, 'and drive away') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38126', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38126 after', 1, count(*) FROM troparia WHERE id = 38126 AND length(text) = 433;
-- troparia 38127 [algorithmic-yy2tt] object: hymn thou; coord-past: and brought; coord-past: and became
UPDATE troparia SET text = replace(replace(replace(text, ' brought ', ' bring '), ' became ', ' become '), 'hymn thou with', 'hymn thee with')
 WHERE id = 38127 AND length(text) = 317 AND instr(text, ' brought ') > 0 AND instr(text, ' became ') > 0 AND instr(text, 'hymn thou with') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38127', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38127 after', 1, count(*) FROM troparia WHERE id = 38127 AND length(text) = 315;
-- troparia 38128 [algorithmic-yy2tt] coord-past: and gave
UPDATE troparia SET text = replace(text, 'and gave birth', 'and give birth')
 WHERE id = 38128 AND length(text) = 308 AND instr(text, 'and gave birth') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38128', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38128 after', 1, count(*) FROM troparia WHERE id = 38128 AND length(text) = 308;
-- troparia 38130 [algorithmic-yy2tt] coord-past: and followed; coord-past: and laid
UPDATE troparia SET text = replace(replace(text, 'followed', 'follow'), 'and laid Him', 'and lay Him')
 WHERE id = 38130 AND length(text) = 399 AND instr(text, 'followed') > 0 AND instr(text, 'and laid Him') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38130', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38130 after', 1, count(*) FROM troparia WHERE id = 38130 AND length(text) = 396;
-- troparia 38132 [algorithmic-yy2tt] coord-past: and preserved
UPDATE troparia SET text = replace(text, 'preserved', 'preserve')
 WHERE id = 38132 AND length(text) = 276 AND instr(text, 'preserved') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38132', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38132 after', 1, count(*) FROM troparia WHERE id = 38132 AND length(text) = 275;
-- troparia 38162 [algorithmic-yy2tt] coord-past: and followed
UPDATE troparia SET text = replace(text, 'followed', 'follow')
 WHERE id = 38162 AND length(text) = 310 AND instr(text, 'followed') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38162', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38162 after', 1, count(*) FROM troparia WHERE id = 38162 AND length(text) = 308;
-- troparia 38165 [algorithmic-yy2tt] coord-past: and followed
UPDATE troparia SET text = replace(text, 'followed', 'follow')
 WHERE id = 38165 AND length(text) = 306 AND instr(text, 'followed') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38165', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38165 after', 1, count(*) FROM troparia WHERE id = 38165 AND length(text) = 304;
-- troparia 38166 [algorithmic-yy2tt] coord-past: and followed
UPDATE troparia SET text = replace(text, 'followed', 'follow')
 WHERE id = 38166 AND length(text) = 308 AND instr(text, 'followed') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38166', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38166 after', 1, count(*) FROM troparia WHERE id = 38166 AND length(text) = 306;
-- troparia 38167 [algorithmic-yy2tt] coord-past: and followed
UPDATE troparia SET text = replace(text, 'followed', 'follow')
 WHERE id = 38167 AND length(text) = 307 AND instr(text, 'followed') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38167', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38167 after', 1, count(*) FROM troparia WHERE id = 38167 AND length(text) = 305;
-- troparia 38205 [algorithmic-yy2tt] object: acclaim thou
UPDATE troparia SET text = replace(text, 'acclaim thou, Pelagia.', 'acclaim thee, Pelagia.')
 WHERE id = 38205 AND length(text) = 158 AND instr(text, 'acclaim thou, Pelagia.') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38205', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38205 after', 1, count(*) FROM troparia WHERE id = 38205 AND length(text) = 158;
-- troparia 38207 [algorithmic-yy2tt] past: thou overthrew
UPDATE troparia SET text = replace(text, 'overthrew', 'didst overthrow')
 WHERE id = 38207 AND length(text) = 304 AND instr(text, 'overthrew') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38207', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38207 after', 1, count(*) FROM troparia WHERE id = 38207 AND length(text) = 310;
-- troparia 38212 [algorithmic-yy2tt] present: thou gush
UPDATE troparia SET text = replace(text, 'thou gush forth', 'thou gushest forth')
 WHERE id = 38212 AND length(text) = 445 AND instr(text, 'thou gush forth') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38212', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38212 after', 1, count(*) FROM troparia WHERE id = 38212 AND length(text) = 448;
-- troparia 38222 [algorithmic-yy2tt] coord-past: and remained; stem: \bdidst (\w+ly )?repuls\b
UPDATE troparia SET text = replace(replace(text, ' repuls ', ' repulse '), 'remained', 'remain')
 WHERE id = 38222 AND length(text) = 256 AND instr(text, ' repuls ') > 0 AND instr(text, 'remained') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38222', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38222 after', 1, count(*) FROM troparia WHERE id = 38222 AND length(text) = 255;
-- troparia 38234 [algorithmic-yy2tt] coord-past-didst: and shed
UPDATE troparia SET text = replace(text, 'and shed ', 'and didst shed ')
 WHERE id = 38234 AND length(text) = 285 AND instr(text, 'and shed ') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38234', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38234 after', 1, count(*) FROM troparia WHERE id = 38234 AND length(text) = 291;
-- troparia 38239 [algorithmic-yy2tt] present: thou pour; coord-aux: and are
UPDATE troparia SET text = replace(replace(text, 'thou pour forth', 'thou pourest forth'), 'and are a', 'and art a')
 WHERE id = 38239 AND length(text) = 168 AND instr(text, 'thou pour forth') > 0 AND instr(text, 'and are a') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38239', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38239 after', 1, count(*) FROM troparia WHERE id = 38239 AND length(text) = 171;
-- troparia 38241 [algorithmic-yy2tt] coord-past: and reached
UPDATE troparia SET text = replace(text, ' reached ', ' reach ')
 WHERE id = 38241 AND length(text) = 241 AND instr(text, ' reached ') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38241', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38241 after', 1, count(*) FROM troparia WHERE id = 38241 AND length(text) = 239;
-- troparia 38246 [algorithmic-yy2tt] present: thou sing
UPDATE troparia SET text = replace(text, 'thou sing the', 'thou singest the')
 WHERE id = 38246 AND length(text) = 320 AND instr(text, 'thou sing the') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38246', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38246 after', 1, count(*) FROM troparia WHERE id = 38246 AND length(text) = 323;
-- troparia 38248 [algorithmic-yy2tt] object: acclaim thou
UPDATE troparia SET text = replace(text, 'acclaim thou with', 'acclaim thee with')
 WHERE id = 38248 AND length(text) = 239 AND instr(text, 'acclaim thou with') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38248', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38248 after', 1, count(*) FROM troparia WHERE id = 38248 AND length(text) = 239;
-- troparia 38266 [algorithmic-yy2tt] past-ed: thou suffered; present: thou possess; coord-past: and subdued
UPDATE troparia SET text = replace(replace(replace(text, ' subdued ', ' subdue '), 'gladly suffered', 'didst gladly suffer'), ' possess ', ' possessest ')
 WHERE id = 38266 AND length(text) = 515 AND instr(text, ' subdued ') > 0 AND instr(text, 'gladly suffered') > 0 AND instr(text, ' possess ') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38266', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38266 after', 1, count(*) FROM troparia WHERE id = 38266 AND length(text) = 521;
-- troparia 38269 [algorithmic-yy2tt] present: thou pray
UPDATE troparia SET text = replace(text, 'fervently pray for', 'fervently prayest for')
 WHERE id = 38269 AND length(text) = 275 AND instr(text, 'fervently pray for') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38269', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38269 after', 1, count(*) FROM troparia WHERE id = 38269 AND length(text) = 278;
-- troparia 38301 [algorithmic-yy2tt] coord-past: and followed
UPDATE troparia SET text = replace(text, 'followed', 'follow')
 WHERE id = 38301 AND length(text) = 306 AND instr(text, 'followed') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38301', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38301 after', 1, count(*) FROM troparia WHERE id = 38301 AND length(text) = 304;
-- troparia 38303 [algorithmic-yy2tt] coord-past: and followed
UPDATE troparia SET text = replace(text, 'followed', 'follow')
 WHERE id = 38303 AND length(text) = 305 AND instr(text, 'followed') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38303', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38303 after', 1, count(*) FROM troparia WHERE id = 38303 AND length(text) = 303;
-- troparia 38305 [algorithmic-yy2tt] coord-past: and followed
UPDATE troparia SET text = replace(text, 'followed', 'follow')
 WHERE id = 38305 AND length(text) = 303 AND instr(text, 'followed') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38305', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38305 after', 1, count(*) FROM troparia WHERE id = 38305 AND length(text) = 301;
-- troparia 38306 [algorithmic-yy2tt] present: thou bestow
UPDATE troparia SET text = replace(text, ' bestow ', ' bestowest ')
 WHERE id = 38306 AND length(text) = 359 AND instr(text, ' bestow ') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38306', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38306 after', 1, count(*) FROM troparia WHERE id = 38306 AND length(text) = 362;
-- troparia 38307 [algorithmic-yy2tt] coord-past-didst: and loved
UPDATE troparia SET text = replace(text, 'and loved the', 'and didst love the')
 WHERE id = 38307 AND length(text) = 238 AND instr(text, 'and loved the') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38307', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38307 after', 1, count(*) FROM troparia WHERE id = 38307 AND length(text) = 243;
-- troparia 38312 [algorithmic-yy2tt] present: thou pour; object: revere thou
UPDATE troparia SET text = replace(replace(text, 'always pour forth', 'always pourest forth'), 'revere thou,
thou', 'revere thee,
thou')
 WHERE id = 38312 AND length(text) = 349 AND instr(text, 'always pour forth') > 0 AND instr(text, 'revere thou,
thou') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38312', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38312 after', 1, count(*) FROM troparia WHERE id = 38312 AND length(text) = 352;
-- troparia 38313 [algorithmic-yy2tt] coord-past-didst: and fought
UPDATE troparia SET text = replace(text, ' fought ', ' didst fight ')
 WHERE id = 38313 AND length(text) = 262 AND instr(text, ' fought ') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38313', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38313 after', 1, count(*) FROM troparia WHERE id = 38313 AND length(text) = 267;
-- troparia 38318 [algorithmic-yy2tt] present: thou abide
UPDATE troparia SET text = replace(text, 'now abide in', 'now abidest in')
 WHERE id = 38318 AND length(text) = 311 AND instr(text, 'now abide in') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38318', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38318 after', 1, count(*) FROM troparia WHERE id = 38318 AND length(text) = 313;
-- troparia 38330 [algorithmic-yy2tt] present: thou pour
UPDATE troparia SET text = replace(text, 'thou pour forth', 'thou pourest forth')
 WHERE id = 38330 AND length(text) = 390 AND instr(text, 'thou pour forth') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38330', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38330 after', 1, count(*) FROM troparia WHERE id = 38330 AND length(text) = 393;
-- troparia 38335 [algorithmic-yy2tt] coord-past-didst: and offered
UPDATE troparia SET text = replace(text, ' offered ', ' didst offer ')
 WHERE id = 38335 AND length(text) = 366 AND instr(text, ' offered ') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38335', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38335 after', 1, count(*) FROM troparia WHERE id = 38335 AND length(text) = 370;
-- troparia 38336 [algorithmic-yy2tt] coord-copula: and offered
UPDATE troparia SET text = replace(text, ' offered ', ' didst offer ')
 WHERE id = 38336 AND length(text) = 410 AND instr(text, ' offered ') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38336', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38336 after', 1, count(*) FROM troparia WHERE id = 38336 AND length(text) = 414;
-- troparia 38337 [algorithmic-yy2tt] present: thou exude
UPDATE troparia SET text = replace(text, 'thou exude healing.', 'thou exudest healing.')
 WHERE id = 38337 AND length(text) = 378 AND instr(text, 'thou exude healing.') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38337', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38337 after', 1, count(*) FROM troparia WHERE id = 38337 AND length(text) = 380;
-- troparia 38352 [algorithmic-yy2tt] coord-past: and followed
UPDATE troparia SET text = replace(text, 'followed', 'follow')
 WHERE id = 38352 AND length(text) = 314 AND instr(text, 'followed') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38352', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38352 after', 1, count(*) FROM troparia WHERE id = 38352 AND length(text) = 312;
-- troparia 38364 [algorithmic-yy2tt] coord-aux: and were; coord-copula: and denounced
UPDATE troparia SET text = replace(replace(text, 'but were not', 'but wast not'), 'denounced', 'didst denounce')
 WHERE id = 38364 AND length(text) = 406 AND instr(text, 'but were not') > 0 AND instr(text, 'denounced') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38364', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38364 after', 1, count(*) FROM troparia WHERE id = 38364 AND length(text) = 411;
-- troparia 38367 [algorithmic-yy2tt] coord-past: and alleviated
UPDATE troparia SET text = replace(text, 'alleviated', 'alleviate')
 WHERE id = 38367 AND length(text) = 392 AND instr(text, 'alleviated') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38367', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38367 after', 1, count(*) FROM troparia WHERE id = 38367 AND length(text) = 391;
-- troparia 38387 [algorithmic-yy2tt] object: granting thou
UPDATE troparia SET text = replace(text, 'granting thou invincible', 'granting thee invincible')
 WHERE id = 38387 AND length(text) = 199 AND instr(text, 'granting thou invincible') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38387', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38387 after', 1, count(*) FROM troparia WHERE id = 38387 AND length(text) = 199;
-- troparia 38399 [algorithmic-yy2tt] present: thou enrich
UPDATE troparia SET text = replace(text, ' enrich ', ' enrichest ')
 WHERE id = 38399 AND length(text) = 321 AND instr(text, ' enrich ') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38399', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38399 after', 1, count(*) FROM troparia WHERE id = 38399 AND length(text) = 324;
-- troparia 38413 [algorithmic-yy2tt] present: thou radiate; coord-past: and came
UPDATE troparia SET text = replace(replace(text, 'and came west,', 'and come west,'), ' radiate ', ' radiatest ')
 WHERE id = 38413 AND length(text) = 341 AND instr(text, 'and came west,') > 0 AND instr(text, ' radiate ') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38413', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38413 after', 1, count(*) FROM troparia WHERE id = 38413 AND length(text) = 343;
-- troparia 38415 [algorithmic-yy2tt] past: Thou bore
UPDATE troparia SET text = replace(text, 'openly bore', 'didst openly bear')
 WHERE id = 38415 AND length(text) = 286 AND instr(text, 'openly bore') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38415', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38415 after', 1, count(*) FROM troparia WHERE id = 38415 AND length(text) = 292;
-- troparia 38418 [algorithmic-yy2tt] coord-past: and followed
UPDATE troparia SET text = replace(text, 'followed', 'follow')
 WHERE id = 38418 AND length(text) = 303 AND instr(text, 'followed') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38418', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38418 after', 1, count(*) FROM troparia WHERE id = 38418 AND length(text) = 301;
-- troparia 38421 [algorithmic-yy2tt] past: Thou bade
UPDATE troparia SET text = replace(text, 'Thou bade Thine', 'Thou didst bid Thine')
 WHERE id = 38421 AND length(text) = 229 AND instr(text, 'Thou bade Thine') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38421', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38421 after', 1, count(*) FROM troparia WHERE id = 38421 AND length(text) = 234;
-- troparia 38422 [algorithmic-yy2tt] coord-past: and followed
UPDATE troparia SET text = replace(text, 'followed', 'follow')
 WHERE id = 38422 AND length(text) = 306 AND instr(text, 'followed') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38422', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38422 after', 1, count(*) FROM troparia WHERE id = 38422 AND length(text) = 304;
-- troparia 38424 [algorithmic-yy2tt] coord-past: and brought
UPDATE troparia SET text = replace(text, ' brought ', ' bring ')
 WHERE id = 38424 AND length(text) = 400 AND instr(text, ' brought ') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38424', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38424 after', 1, count(*) FROM troparia WHERE id = 38424 AND length(text) = 398;
-- troparia 38426 [algorithmic-yy2tt] present: thou pour
UPDATE troparia SET text = replace(text, 'thou pour forth', 'thou pourest forth')
 WHERE id = 38426 AND length(text) = 249 AND instr(text, 'thou pour forth') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38426', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38426 after', 1, count(*) FROM troparia WHERE id = 38426 AND length(text) = 252;
-- troparia 38433 [algorithmic-yy2tt] coord-past: and followed
UPDATE troparia SET text = replace(text, 'followed', 'follow')
 WHERE id = 38433 AND length(text) = 328 AND instr(text, 'followed') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38433', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38433 after', 1, count(*) FROM troparia WHERE id = 38433 AND length(text) = 326;
-- troparia 38434 [algorithmic-yy2tt] coord-past: and received
UPDATE troparia SET text = replace(text, 'received', 'receive')
 WHERE id = 38434 AND length(text) = 253 AND instr(text, 'received') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38434', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38434 after', 1, count(*) FROM troparia WHERE id = 38434 AND length(text) = 252;
-- troparia 38452 [algorithmic-yy2tt] coord-past: and followed
UPDATE troparia SET text = replace(text, 'followed', 'follow')
 WHERE id = 38452 AND length(text) = 325 AND instr(text, 'followed') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38452', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38452 after', 1, count(*) FROM troparia WHERE id = 38452 AND length(text) = 323;
-- troparia 38462 [algorithmic-yy2tt] coord-past: and followed
UPDATE troparia SET text = replace(text, 'followed', 'follow')
 WHERE id = 38462 AND length(text) = 328 AND instr(text, 'followed') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38462', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38462 after', 1, count(*) FROM troparia WHERE id = 38462 AND length(text) = 326;
-- troparia 38465 [algorithmic-yy2tt] stem: \bdidst (\w+ly )?passe\b
UPDATE troparia SET text = replace(text, 'didst passe to', 'didst pass to')
 WHERE id = 38465 AND length(text) = 597 AND instr(text, 'didst passe to') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38465', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38465 after', 1, count(*) FROM troparia WHERE id = 38465 AND length(text) = 596;
-- troparia 38466 [algorithmic-yy2tt] past-ed: thou labored
UPDATE troparia SET text = replace(text, 'especially labored', 'didst especially labor')
 WHERE id = 38466 AND length(text) = 472 AND instr(text, 'especially labored') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38466', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38466 after', 1, count(*) FROM troparia WHERE id = 38466 AND length(text) = 476;
-- troparia 38467 [algorithmic-yy2tt] stem: \bdidst (\w+ly )?repuls\b
UPDATE troparia SET text = replace(text, ' repuls ', ' repulse ')
 WHERE id = 38467 AND length(text) = 273 AND instr(text, ' repuls ') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38467', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38467 after', 1, count(*) FROM troparia WHERE id = 38467 AND length(text) = 274;
-- troparia 38481 [algorithmic-yy2tt] coord-past: and followed
UPDATE troparia SET text = replace(text, 'followed', 'follow')
 WHERE id = 38481 AND length(text) = 309 AND instr(text, 'followed') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38481', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38481 after', 1, count(*) FROM troparia WHERE id = 38481 AND length(text) = 307;
-- troparia 38483 [algorithmic-yy2tt] coord-past: and followed
UPDATE troparia SET text = replace(text, 'followed', 'follow')
 WHERE id = 38483 AND length(text) = 328 AND instr(text, 'followed') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38483', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38483 after', 1, count(*) FROM troparia WHERE id = 38483 AND length(text) = 326;
-- troparia 38488 [algorithmic-yy2tt] coord-past: and endured
UPDATE troparia SET text = replace(text, ' endured ', ' endure ')
 WHERE id = 38488 AND length(text) = 270 AND instr(text, ' endured ') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38488', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38488 after', 1, count(*) FROM troparia WHERE id = 38488 AND length(text) = 269;
-- troparia 38493 [algorithmic-yy2tt] present: Thou order; coord-present: and give
UPDATE troparia SET text = replace(replace(text, 'mercifully order all', 'mercifully orderest all'), 'and give that', 'and givest that')
 WHERE id = 38493 AND length(text) = 263 AND instr(text, 'mercifully order all') > 0 AND instr(text, 'and give that') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38493', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38493 after', 1, count(*) FROM troparia WHERE id = 38493 AND length(text) = 268;
-- troparia 38494 [algorithmic-yy2tt] past: thou foretold
UPDATE troparia SET text = replace(text, 'prophetically foretold', 'didst prophetically foretell')
 WHERE id = 38494 AND length(text) = 317 AND instr(text, 'prophetically foretold') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38494', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38494 after', 1, count(*) FROM troparia WHERE id = 38494 AND length(text) = 323;
-- troparia 38495 [algorithmic-yy2tt] past-ed: thou expounded
UPDATE troparia SET text = replace(text, 'clearly expounded', 'didst clearly expound')
 WHERE id = 38495 AND length(text) = 293 AND instr(text, 'clearly expounded') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38495', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38495 after', 1, count(*) FROM troparia WHERE id = 38495 AND length(text) = 297;
-- troparia 38499 [algorithmic-yy2tt] inverted-aux: are Thou
UPDATE troparia SET text = replace(text, 'Blessed are Thou', 'Blessed art Thou')
 WHERE id = 38499 AND length(text) = 204 AND instr(text, 'Blessed are Thou') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38499', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38499 after', 1, count(*) FROM troparia WHERE id = 38499 AND length(text) = 204;
-- troparia 38506 [algorithmic-yy2tt] object: making thou
UPDATE troparia SET text = replace(text, 'making thou a', 'making thee a')
 WHERE id = 38506 AND length(text) = 341 AND instr(text, 'making thou a') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38506', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38506 after', 1, count(*) FROM troparia WHERE id = 38506 AND length(text) = 341;
-- troparia 38510 [algorithmic-yy2tt] inverted-aux: are Thou
UPDATE troparia SET text = replace(text, 'Blessed are Thou', 'Blessed art Thou')
 WHERE id = 38510 AND length(text) = 204 AND instr(text, 'Blessed are Thou') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38510', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38510 after', 1, count(*) FROM troparia WHERE id = 38510 AND length(text) = 204;
-- troparia 38511 [algorithmic-yy2tt] coord-past: and brought
UPDATE troparia SET text = replace(text, 'and brought him', 'and bring him')
 WHERE id = 38511 AND length(text) = 257 AND instr(text, 'and brought him') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38511', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38511 after', 1, count(*) FROM troparia WHERE id = 38511 AND length(text) = 255;
-- troparia 38513 [algorithmic-yy2tt] coord-past: and lived
UPDATE troparia SET text = replace(text, 'and lived with', 'and live with')
 WHERE id = 38513 AND length(text) = 487 AND instr(text, 'and lived with') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38513', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38513 after', 1, count(*) FROM troparia WHERE id = 38513 AND length(text) = 486;
-- troparia 38517 [algorithmic-yy2tt] inverted-aux: are Thou
UPDATE troparia SET text = replace(text, 'Blessed are Thou', 'Blessed art Thou')
 WHERE id = 38517 AND length(text) = 204 AND instr(text, 'Blessed are Thou') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38517', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38517 after', 1, count(*) FROM troparia WHERE id = 38517 AND length(text) = 204;
-- troparia 38525 [algorithmic-yy2tt] present: thou sing
UPDATE troparia SET text = replace(text, 'thou sing to', 'thou singest to')
 WHERE id = 38525 AND length(text) = 258 AND instr(text, 'thou sing to') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38525', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38525 after', 1, count(*) FROM troparia WHERE id = 38525 AND length(text) = 261;
-- troparia 38526 [algorithmic-yy2tt] coord-past: and slew
UPDATE troparia SET text = replace(text, 'and slew the', 'and slay the')
 WHERE id = 38526 AND length(text) = 253 AND instr(text, 'and slew the') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38526', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38526 after', 1, count(*) FROM troparia WHERE id = 38526 AND length(text) = 253;
-- troparia 38528 [algorithmic-yy2tt] coord-past: and followed
UPDATE troparia SET text = replace(text, 'followed', 'follow')
 WHERE id = 38528 AND length(text) = 326 AND instr(text, 'followed') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38528', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38528 after', 1, count(*) FROM troparia WHERE id = 38528 AND length(text) = 324;
-- troparia 38543 [algorithmic-yy2tt] past: Thou taught; present: thou rejoice; coord-present: and intercede
UPDATE troparia SET text = replace(replace(replace(text, 'clearly taught', 'didst clearly teach'), ' rejoice ', ' rejoicest '), 'intercede', 'intercedest')
 WHERE id = 38543 AND length(text) = 211 AND instr(text, 'clearly taught') > 0 AND instr(text, ' rejoice ') > 0 AND instr(text, 'intercede') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38543', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38543 after', 1, count(*) FROM troparia WHERE id = 38543 AND length(text) = 220;
-- troparia 38545 [algorithmic-yy2tt] present: thou live; coord-past: and preserved
UPDATE troparia SET text = replace(replace(text, 'preserved', 'preserve'), 'now live with', 'now livest with')
 WHERE id = 38545 AND length(text) = 230 AND instr(text, 'preserved') > 0 AND instr(text, 'now live with') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38545', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38545 after', 1, count(*) FROM troparia WHERE id = 38545 AND length(text) = 231;
-- troparia 38548 [algorithmic-yy2tt] past-ed: thou vanquished
UPDATE troparia SET text = replace(text, 'completely vanquished', 'didst completely vanquish')
 WHERE id = 38548 AND length(text) = 302 AND instr(text, 'completely vanquished') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38548', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38548 after', 1, count(*) FROM troparia WHERE id = 38548 AND length(text) = 306;
-- troparia 38549 [algorithmic-yy2tt] coord-past: and followed
UPDATE troparia SET text = replace(text, 'followed', 'follow')
 WHERE id = 38549 AND length(text) = 325 AND instr(text, 'followed') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38549', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38549 after', 1, count(*) FROM troparia WHERE id = 38549 AND length(text) = 323;
-- troparia 38552 [algorithmic-yy2tt] present: Thou shine; coord-present: and enlighten
UPDATE troparia SET text = replace(replace(text, 'Thou shine forth', 'Thou shinest forth'), 'enlighten', 'enlightenest')
 WHERE id = 38552 AND length(text) = 247 AND instr(text, 'Thou shine forth') > 0 AND instr(text, 'enlighten') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38552', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38552 after', 1, count(*) FROM troparia WHERE id = 38552 AND length(text) = 252;
-- troparia 38553 [algorithmic-yy2tt] present: thou intercede
UPDATE troparia SET text = replace(text, 'intercede', 'intercedest')
 WHERE id = 38553 AND length(text) = 278 AND instr(text, 'intercede') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38553', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38553 after', 1, count(*) FROM troparia WHERE id = 38553 AND length(text) = 280;
-- troparia 38557 [algorithmic-yy2tt] coord-past: and lived
UPDATE troparia SET text = replace(text, 'and lived in', 'and live in')
 WHERE id = 38557 AND length(text) = 229 AND instr(text, 'and lived in') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38557', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38557 after', 1, count(*) FROM troparia WHERE id = 38557 AND length(text) = 228;
-- troparia 38565 [algorithmic-yy2tt] obj-after-have: have thou
UPDATE troparia SET text = replace(text, 'have thou as', 'have thee as')
 WHERE id = 38565 AND length(text) = 356 AND instr(text, 'have thou as') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38565', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38565 after', 1, count(*) FROM troparia WHERE id = 38565 AND length(text) = 356;
-- troparia 38567 [algorithmic-yy2tt] coord-past: and attained
UPDATE troparia SET text = replace(text, 'attained', 'attain')
 WHERE id = 38567 AND length(text) = 301 AND instr(text, 'attained') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38567', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38567 after', 1, count(*) FROM troparia WHERE id = 38567 AND length(text) = 299;
-- troparia 38569 [algorithmic-yy2tt] coord-past: and attained
UPDATE troparia SET text = replace(text, 'attained', 'attain')
 WHERE id = 38569 AND length(text) = 300 AND instr(text, 'attained') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38569', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38569 after', 1, count(*) FROM troparia WHERE id = 38569 AND length(text) = 298;
-- troparia 38573 [algorithmic-yy2tt] coord-past: and kept
UPDATE troparia SET text = replace(text, 'and kept the', 'and keep the')
 WHERE id = 38573 AND length(text) = 271 AND instr(text, 'and kept the') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38573', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38573 after', 1, count(*) FROM troparia WHERE id = 38573 AND length(text) = 271;
-- troparia 38575 [algorithmic-yy2tt] object: wound thou
UPDATE troparia SET text = replace(text, 'wound thou.
O', 'wound thee.
O')
 WHERE id = 38575 AND length(text) = 479 AND instr(text, 'wound thou.
O') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38575', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38575 after', 1, count(*) FROM troparia WHERE id = 38575 AND length(text) = 479;
-- troparia 38581 [algorithmic-yy2tt] obj-after-have: have thou
UPDATE troparia SET text = replace(text, 'have thou as', 'have thee as')
 WHERE id = 38581 AND length(text) = 320 AND instr(text, 'have thou as') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38581', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38581 after', 1, count(*) FROM troparia WHERE id = 38581 AND length(text) = 320;
-- troparia 38585 [algorithmic-yy2tt] coord-past: and kept
UPDATE troparia SET text = replace(text, 'and kept the', 'and keep the')
 WHERE id = 38585 AND length(text) = 264 AND instr(text, 'and kept the') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38585', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38585 after', 1, count(*) FROM troparia WHERE id = 38585 AND length(text) = 264;
-- troparia 38597 [algorithmic-yy2tt] present: thou pray
UPDATE troparia SET text = replace(text, 'unceasingly pray to', 'unceasingly prayest to')
 WHERE id = 38597 AND length(text) = 240 AND instr(text, 'unceasingly pray to') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38597', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38597 after', 1, count(*) FROM troparia WHERE id = 38597 AND length(text) = 243;
-- troparia 38600 [algorithmic-yy2tt] coord-past: and kept
UPDATE troparia SET text = replace(text, 'and kept the', 'and keep the')
 WHERE id = 38600 AND length(text) = 284 AND instr(text, 'and kept the') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38600', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38600 after', 1, count(*) FROM troparia WHERE id = 38600 AND length(text) = 284;
-- troparia 38602 [algorithmic-yy2tt] coord-past: and saved
UPDATE troparia SET text = replace(text, 'and saved thy', 'and save thy')
 WHERE id = 38602 AND length(text) = 291 AND instr(text, 'and saved thy') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38602', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38602 after', 1, count(*) FROM troparia WHERE id = 38602 AND length(text) = 290;
-- troparia 38607 [algorithmic-yy2tt] present: thou pour; coord-past: and lived
UPDATE troparia SET text = replace(replace(text, 'and lived with', 'and live with'), 'thou pour forth', 'thou pourest forth')
 WHERE id = 38607 AND length(text) = 468 AND instr(text, 'and lived with') > 0 AND instr(text, 'thou pour forth') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38607', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38607 after', 1, count(*) FROM troparia WHERE id = 38607 AND length(text) = 470;
-- troparia 38609 [algorithmic-yy2tt] vocative: thou, as a loving father, did
UPDATE troparia SET text = replace(text, 'father, did not', 'father, didst not')
 WHERE id = 38609 AND length(text) = 451 AND instr(text, 'father, did not') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38609', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38609 after', 1, count(*) FROM troparia WHERE id = 38609 AND length(text) = 453;
-- troparia 38611 [algorithmic-yy2tt] coord-aux: and were
UPDATE troparia SET text = replace(text, 'but were unjustly', 'but wast unjustly')
 WHERE id = 38611 AND length(text) = 550 AND instr(text, 'but were unjustly') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38611', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38611 after', 1, count(*) FROM troparia WHERE id = 38611 AND length(text) = 550;
-- troparia 38612 [algorithmic-yy2tt] coord-past: and showed
UPDATE troparia SET text = replace(text, ' showed ', ' show ')
 WHERE id = 38612 AND length(text) = 341 AND instr(text, ' showed ') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38612', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38612 after', 1, count(*) FROM troparia WHERE id = 38612 AND length(text) = 339;
-- troparia 38625 [algorithmic-yy2tt] coord-past: and appeared
UPDATE troparia SET text = replace(text, 'appeared', 'appear')
 WHERE id = 38625 AND length(text) = 262 AND instr(text, 'appeared') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38625', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38625 after', 1, count(*) FROM troparia WHERE id = 38625 AND length(text) = 260;
-- troparia 38638 [algorithmic-yy2tt] present: thou pour
UPDATE troparia SET text = replace(text, 'thou pour forth', 'thou pourest forth')
 WHERE id = 38638 AND length(text) = 579 AND instr(text, 'thou pour forth') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38638', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38638 after', 1, count(*) FROM troparia WHERE id = 38638 AND length(text) = 582;
-- troparia 38640 [algorithmic-yy2tt] present: thou pour
UPDATE troparia SET text = replace(text, 'thou pour forth', 'thou pourest forth')
 WHERE id = 38640 AND length(text) = 573 AND instr(text, 'thou pour forth') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38640', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38640 after', 1, count(*) FROM troparia WHERE id = 38640 AND length(text) = 576;
-- troparia 38641 [algorithmic-yy2tt] coord-past: and established
UPDATE troparia SET text = replace(text, 'established', 'establish')
 WHERE id = 38641 AND length(text) = 481 AND instr(text, 'established') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38641', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38641 after', 1, count(*) FROM troparia WHERE id = 38641 AND length(text) = 479;
-- troparia 38663 [algorithmic-yy2tt] coord-past: and established
UPDATE troparia SET text = replace(text, 'established', 'establish')
 WHERE id = 38663 AND length(text) = 275 AND instr(text, 'established') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38663', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38663 after', 1, count(*) FROM troparia WHERE id = 38663 AND length(text) = 273;
-- troparia 38666 [algorithmic-yy2tt] present: thou pray
UPDATE troparia SET text = replace(text, 'unceasingly pray to', 'unceasingly prayest to')
 WHERE id = 38666 AND length(text) = 281 AND instr(text, 'unceasingly pray to') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38666', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38666 after', 1, count(*) FROM troparia WHERE id = 38666 AND length(text) = 284;
-- troparia 38668 [algorithmic-yy2tt] present: thou rebuke
UPDATE troparia SET text = replace(text, ' rebuke ', ' rebukest ')
 WHERE id = 38668 AND length(text) = 308 AND instr(text, ' rebuke ') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38668', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38668 after', 1, count(*) FROM troparia WHERE id = 38668 AND length(text) = 310;
-- troparia 38682 [algorithmic-yy2tt] coord-past: and proclaimed
UPDATE troparia SET text = replace(text, 'proclaimed', 'proclaim')
 WHERE id = 38682 AND length(text) = 191 AND instr(text, 'proclaimed') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38682', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38682 after', 1, count(*) FROM troparia WHERE id = 38682 AND length(text) = 189;
-- troparia 38705 [algorithmic-yy2tt] coord-past: and left
UPDATE troparia SET text = replace(text, 'and left thy', 'and leave thy')
 WHERE id = 38705 AND length(text) = 208 AND instr(text, 'and left thy') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38705', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38705 after', 1, count(*) FROM troparia WHERE id = 38705 AND length(text) = 209;
-- troparia 38706 [algorithmic-yy2tt] coord-past: and overthrew
UPDATE troparia SET text = replace(text, 'overthrew', 'overthrow')
 WHERE id = 38706 AND length(text) = 243 AND instr(text, 'overthrew') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38706', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38706 after', 1, count(*) FROM troparia WHERE id = 38706 AND length(text) = 243;
-- troparia 38709 [algorithmic-yy2tt] past: thou slew
UPDATE troparia SET text = replace(text, 'thou slew the', 'thou didst slay the')
 WHERE id = 38709 AND length(text) = 265 AND instr(text, 'thou slew the') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38709', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38709 after', 1, count(*) FROM troparia WHERE id = 38709 AND length(text) = 271;
-- troparia 38710 [algorithmic-yy2tt] coord-past: and followed
UPDATE troparia SET text = replace(text, 'followed', 'follow')
 WHERE id = 38710 AND length(text) = 328 AND instr(text, 'followed') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38710', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38710 after', 1, count(*) FROM troparia WHERE id = 38710 AND length(text) = 326;
-- troparia 38717 [algorithmic-yy2tt] object: knowing thou
UPDATE troparia SET text = replace(text, 'knowing thou to', 'knowing thee to')
 WHERE id = 38717 AND length(text) = 249 AND instr(text, 'knowing thou to') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38717', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38717 after', 1, count(*) FROM troparia WHERE id = 38717 AND length(text) = 249;
-- troparia 38720 [algorithmic-yy2tt] coord-copula: and offered
UPDATE troparia SET text = replace(text, ' offered ', ' didst offer ')
 WHERE id = 38720 AND length(text) = 298 AND instr(text, ' offered ') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38720', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38720 after', 1, count(*) FROM troparia WHERE id = 38720 AND length(text) = 302;
-- troparia 38728 [algorithmic-yy2tt] past-ed: Thou preached
UPDATE troparia SET text = replace(text, 'openly preached', 'didst openly preach')
 WHERE id = 38728 AND length(text) = 285 AND instr(text, 'openly preached') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38728', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38728 after', 1, count(*) FROM troparia WHERE id = 38728 AND length(text) = 289;
-- troparia 38738 [algorithmic-yy2tt] object: receiving thou
UPDATE troparia SET text = replace(text, 'receiving thou, its', 'receiving thee, its')
 WHERE id = 38738 AND length(text) = 626 AND instr(text, 'receiving thou, its') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38738', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38738 after', 1, count(*) FROM troparia WHERE id = 38738 AND length(text) = 626;
-- troparia 38752 [algorithmic-yy2tt] past: thou taught; present: thou stand
UPDATE troparia SET text = replace(replace(text, 'humbly taught', 'didst humbly teach'), 'now stand before', 'now standest before')
 WHERE id = 38752 AND length(text) = 234 AND instr(text, 'humbly taught') > 0 AND instr(text, 'now stand before') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38752', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38752 after', 1, count(*) FROM troparia WHERE id = 38752 AND length(text) = 242;
-- troparia 38754 [algorithmic-yy2tt] coord-past: and showed
UPDATE troparia SET text = replace(text, ' showed ', ' show ')
 WHERE id = 38754 AND length(text) = 341 AND instr(text, ' showed ') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38754', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38754 after', 1, count(*) FROM troparia WHERE id = 38754 AND length(text) = 339;
-- troparia 38775 [algorithmic-yy2tt] coord-past: and followed
UPDATE troparia SET text = replace(text, 'followed', 'follow')
 WHERE id = 38775 AND length(text) = 330 AND instr(text, 'followed') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38775', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38775 after', 1, count(*) FROM troparia WHERE id = 38775 AND length(text) = 328;
-- troparia 38784 [algorithmic-yy2tt] coord-copula: and became
UPDATE troparia SET text = replace(text, ' became ', ' didst become ')
 WHERE id = 38784 AND length(text) = 578 AND instr(text, ' became ') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38784', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38784 after', 1, count(*) FROM troparia WHERE id = 38784 AND length(text) = 584;
-- troparia 38785 [algorithmic-yy2tt] coord-past: and built
UPDATE troparia SET text = replace(text, 'and built a', 'and build a')
 WHERE id = 38785 AND length(text) = 435 AND instr(text, 'and built a') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38785', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38785 after', 1, count(*) FROM troparia WHERE id = 38785 AND length(text) = 435;
-- troparia 38786 [algorithmic-yy2tt] coord-past: and instituted
UPDATE troparia SET text = replace(text, 'instituted', 'institute')
 WHERE id = 38786 AND length(text) = 358 AND instr(text, 'instituted') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38786', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38786 after', 1, count(*) FROM troparia WHERE id = 38786 AND length(text) = 357;
-- troparia 38789 [algorithmic-yy2tt] coord-past: and followed
UPDATE troparia SET text = replace(text, 'followed', 'follow')
 WHERE id = 38789 AND length(text) = 308 AND instr(text, 'followed') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38789', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38789 after', 1, count(*) FROM troparia WHERE id = 38789 AND length(text) = 306;
-- troparia 38790 [algorithmic-yy2tt] past-ed: thou contested; past-ed: thou endured
UPDATE troparia SET text = replace(replace(text, 'steadfastly contested,', 'didst steadfastly contest,'), 'bravely endured', 'didst bravely endure')
 WHERE id = 38790 AND length(text) = 256 AND instr(text, 'steadfastly contested,') > 0 AND instr(text, 'bravely endured') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38790', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38790 after', 1, count(*) FROM troparia WHERE id = 38790 AND length(text) = 265;
-- troparia 38800 [algorithmic-yy2tt] coord-past: and followed
UPDATE troparia SET text = replace(text, 'followed', 'follow')
 WHERE id = 38800 AND length(text) = 307 AND instr(text, 'followed') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38800', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38800 after', 1, count(*) FROM troparia WHERE id = 38800 AND length(text) = 305;
-- troparia 38804 [algorithmic-yy2tt] present: thou protect
UPDATE troparia SET text = replace(text, ' protect ', ' protectest ')
 WHERE id = 38804 AND length(text) = 321 AND instr(text, ' protect ') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38804', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38804 after', 1, count(*) FROM troparia WHERE id = 38804 AND length(text) = 324;
-- troparia 38805 [algorithmic-yy2tt] obj-after-have: have thou
UPDATE troparia SET text = replace(text, 'have thou as', 'have thee as')
 WHERE id = 38805 AND length(text) = 358 AND instr(text, 'have thou as') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38805', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38805 after', 1, count(*) FROM troparia WHERE id = 38805 AND length(text) = 358;
-- troparia 38809 [algorithmic-yy2tt] coord-past: and followed
UPDATE troparia SET text = replace(text, 'followed', 'follow')
 WHERE id = 38809 AND length(text) = 304 AND instr(text, 'followed') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38809', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38809 after', 1, count(*) FROM troparia WHERE id = 38809 AND length(text) = 302;
-- troparia 38810 [algorithmic-yy2tt] object: bless thou
UPDATE troparia SET text = replace(text, 'bless thou, servant', 'bless thee, servant')
 WHERE id = 38810 AND length(text) = 193 AND instr(text, 'bless thou, servant') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38810', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38810 after', 1, count(*) FROM troparia WHERE id = 38810 AND length(text) = 193;
-- troparia 38811 [algorithmic-yy2tt] coord-past: and followed
UPDATE troparia SET text = replace(text, 'followed', 'follow')
 WHERE id = 38811 AND length(text) = 304 AND instr(text, 'followed') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38811', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38811 after', 1, count(*) FROM troparia WHERE id = 38811 AND length(text) = 302;
-- troparia 38821 [algorithmic-yy2tt] subject-thee: love thee didst; coord-aux: and were
UPDATE troparia SET text = replace(replace(text, 'love thee didst', 'love thou didst'), 'but were revealed', 'but wast revealed')
 WHERE id = 38821 AND length(text) = 421 AND instr(text, 'love thee didst') > 0 AND instr(text, 'but were revealed') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38821', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38821 after', 1, count(*) FROM troparia WHERE id = 38821 AND length(text) = 421;
-- troparia 38827 [algorithmic-yy2tt] object: hymn thou
UPDATE troparia SET text = replace(text, 'hymn thou, O', 'hymn thee, O')
 WHERE id = 38827 AND length(text) = 338 AND instr(text, 'hymn thou, O') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38827', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38827 after', 1, count(*) FROM troparia WHERE id = 38827 AND length(text) = 338;
-- troparia 38832 [algorithmic-yy2tt] coord-past: and followed
UPDATE troparia SET text = replace(text, 'followed', 'follow')
 WHERE id = 38832 AND length(text) = 328 AND instr(text, 'followed') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38832', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38832 after', 1, count(*) FROM troparia WHERE id = 38832 AND length(text) = 326;
-- troparia 38859 [algorithmic-yy2tt] coord-past: and received
UPDATE troparia SET text = replace(text, 'received', 'receive')
 WHERE id = 38859 AND length(text) = 518 AND instr(text, 'received') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38859', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38859 after', 1, count(*) FROM troparia WHERE id = 38859 AND length(text) = 517;
-- troparia 38860 [algorithmic-yy2tt] present: thou protect
UPDATE troparia SET text = replace(text, ' protect ', ' protectest ')
 WHERE id = 38860 AND length(text) = 321 AND instr(text, ' protect ') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38860', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38860 after', 1, count(*) FROM troparia WHERE id = 38860 AND length(text) = 324;
-- troparia 38861 [algorithmic-yy2tt] obj-after-have: have thou
UPDATE troparia SET text = replace(text, 'have thou as', 'have thee as')
 WHERE id = 38861 AND length(text) = 358 AND instr(text, 'have thou as') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38861', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38861 after', 1, count(*) FROM troparia WHERE id = 38861 AND length(text) = 358;
-- troparia 38863 [algorithmic-yy2tt] present: thou offer
UPDATE troparia SET text = replace(text, 'always offer up', 'always offerest up')
 WHERE id = 38863 AND length(text) = 437 AND instr(text, 'always offer up') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38863', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38863 after', 1, count(*) FROM troparia WHERE id = 38863 AND length(text) = 440;
-- troparia 38867 [algorithmic-yy2tt] object: had thou; obj-after-have: have thou
UPDATE troparia SET text = replace(replace(text, 'had thou as', 'had thee as'), 'have thou as', 'have thee as')
 WHERE id = 38867 AND length(text) = 318 AND instr(text, 'had thou as') > 0 AND instr(text, 'have thou as') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38867', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38867 after', 1, count(*) FROM troparia WHERE id = 38867 AND length(text) = 318;
-- troparia 38871 [algorithmic-yy2tt] present: thou gush; present: thou nourish
UPDATE troparia SET text = replace(replace(text, 'mystically gush forth', 'mystically gushest forth'), ' nourish ', ' nourishest ')
 WHERE id = 38871 AND length(text) = 379 AND instr(text, 'mystically gush forth') > 0 AND instr(text, ' nourish ') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38871', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38871 after', 1, count(*) FROM troparia WHERE id = 38871 AND length(text) = 385;
-- troparia 38873 [algorithmic-yy2tt] present: thou radiate; present: thou illumine; object: acclaim thou
UPDATE troparia SET text = replace(replace(replace(text, ' radiate ', ' radiatest '), 'illumine', 'illuminest'), 'acclaim thou.', 'acclaim thee.')
 WHERE id = 38873 AND length(text) = 273 AND instr(text, ' radiate ') > 0 AND instr(text, 'illumine') > 0 AND instr(text, 'acclaim thou.') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38873', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38873 after', 1, count(*) FROM troparia WHERE id = 38873 AND length(text) = 277;
-- troparia 38876 [algorithmic-yy2tt] object: found thou
UPDATE troparia SET text = replace(text, 'found thou to', 'found thee to')
 WHERE id = 38876 AND length(text) = 382 AND instr(text, 'found thou to') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38876', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38876 after', 1, count(*) FROM troparia WHERE id = 38876 AND length(text) = 382;
-- troparia 38880 [algorithmic-yy2tt] coord-aux: and were
UPDATE troparia SET text = replace(text, 'but were unjustly', 'but wast unjustly')
 WHERE id = 38880 AND length(text) = 550 AND instr(text, 'but were unjustly') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38880', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38880 after', 1, count(*) FROM troparia WHERE id = 38880 AND length(text) = 550;
-- troparia 38898 [algorithmic-yy2tt] past-ed: thou sounded; coord-aux: and were
UPDATE troparia SET text = replace(replace(text, 'clearly sounded', 'didst clearly sound'), 'and were revealed', 'and wast revealed')
 WHERE id = 38898 AND length(text) = 239 AND instr(text, 'clearly sounded') > 0 AND instr(text, 'and were revealed') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38898', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38898 after', 1, count(*) FROM troparia WHERE id = 38898 AND length(text) = 243;
-- troparia 38909 [algorithmic-yy2tt] past-ed: thou gathered; coord-past: and tended
UPDATE troparia SET text = replace(text, 'wisely gathered and tended.', 'didst wisely gather and tend.')
 WHERE id = 38909 AND length(text) = 425 AND instr(text, 'wisely gathered and tended.') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38909', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38909 after', 1, count(*) FROM troparia WHERE id = 38909 AND length(text) = 427;
-- troparia 38910 [algorithmic-yy2tt] past-ed: Thou settled
UPDATE troparia SET text = replace(text, 'courageously settled', 'didst courageously settle')
 WHERE id = 38910 AND length(text) = 430 AND instr(text, 'courageously settled') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38910', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38910 after', 1, count(*) FROM troparia WHERE id = 38910 AND length(text) = 435;
-- troparia 38914 [algorithmic-yy2tt] coord-past: and followed
UPDATE troparia SET text = replace(text, 'followed', 'follow')
 WHERE id = 38914 AND length(text) = 333 AND instr(text, 'followed') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38914', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38914 after', 1, count(*) FROM troparia WHERE id = 38914 AND length(text) = 331;
-- troparia 38918 [algorithmic-yy2tt] object: know thou
UPDATE troparia SET text = replace(text, 'know thou as', 'know thee as')
 WHERE id = 38918 AND length(text) = 453 AND instr(text, 'know thou as') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38918', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38918 after', 1, count(*) FROM troparia WHERE id = 38918 AND length(text) = 453;
-- troparia 38930 [algorithmic-yy2tt] past-ed: thou showed
UPDATE troparia SET text = replace(text, 'courageously showed', 'didst courageously show')
 WHERE id = 38930 AND length(text) = 332 AND instr(text, 'courageously showed') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38930', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38930 after', 1, count(*) FROM troparia WHERE id = 38930 AND length(text) = 336;
-- troparia 38932 [algorithmic-yy2tt] object: offer thou
UPDATE troparia SET text = replace(text, 'offer thou songs', 'offer thee songs')
 WHERE id = 38932 AND length(text) = 393 AND instr(text, 'offer thou songs') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38932', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38932 after', 1, count(*) FROM troparia WHERE id = 38932 AND length(text) = 393;
-- troparia 38950 [algorithmic-yy2tt] present: thou stand
UPDATE troparia SET text = replace(text, 'now stand before', 'now standest before')
 WHERE id = 38950 AND length(text) = 207 AND instr(text, 'now stand before') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38950', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38950 after', 1, count(*) FROM troparia WHERE id = 38950 AND length(text) = 210;
-- troparia 38954 [algorithmic-yy2tt] coord-past: and shone
UPDATE troparia SET text = replace(text, 'and shone ascetically', 'and shine ascetically')
 WHERE id = 38954 AND length(text) = 311 AND instr(text, 'and shone ascetically') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38954', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38954 after', 1, count(*) FROM troparia WHERE id = 38954 AND length(text) = 311;
-- troparia 38955 [algorithmic-yy2tt] past-ed: thou illumined; coord-past: and restored
UPDATE troparia SET text = replace(replace(text, 'graciously illumined', 'didst graciously illumine'), 'restored', 'restore')
 WHERE id = 38955 AND length(text) = 474 AND instr(text, 'graciously illumined') > 0 AND instr(text, 'restored') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38955', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38955 after', 1, count(*) FROM troparia WHERE id = 38955 AND length(text) = 478;
-- troparia 38956 [algorithmic-yy2tt] coord-past: and instructed
UPDATE troparia SET text = replace(text, 'instructed', 'instruct')
 WHERE id = 38956 AND length(text) = 463 AND instr(text, 'instructed') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38956', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38956 after', 1, count(*) FROM troparia WHERE id = 38956 AND length(text) = 461;
-- troparia 38967 [algorithmic-yy2tt] coord-past: and followed
UPDATE troparia SET text = replace(text, 'followed', 'follow')
 WHERE id = 38967 AND length(text) = 308 AND instr(text, 'followed') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38967', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38967 after', 1, count(*) FROM troparia WHERE id = 38967 AND length(text) = 306;
-- troparia 38971 [algorithmic-yy2tt] subject-thee: love thee didst
UPDATE troparia SET text = replace(text, 'love thee didst', 'love thou didst')
 WHERE id = 38971 AND length(text) = 627 AND instr(text, 'love thee didst') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38971', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38971 after', 1, count(*) FROM troparia WHERE id = 38971 AND length(text) = 627;
-- troparia 38975 [algorithmic-yy2tt] present: thou remain
UPDATE troparia SET text = replace(text, ' remain ', ' remainest ')
 WHERE id = 38975 AND length(text) = 281 AND instr(text, ' remain ') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38975', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38975 after', 1, count(*) FROM troparia WHERE id = 38975 AND length(text) = 284;
-- troparia 38977 [algorithmic-yy2tt] stem: \bdidst (\w+ly )?confesse\b
UPDATE troparia SET text = replace(text, 'confesse', 'confess')
 WHERE id = 38977 AND length(text) = 294 AND instr(text, 'confesse') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38977', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38977 after', 1, count(*) FROM troparia WHERE id = 38977 AND length(text) = 293;
-- troparia 38982 [algorithmic-yy2tt] obj-after-have: have thou
UPDATE troparia SET text = replace(text, 'have thou as', 'have thee as')
 WHERE id = 38982 AND length(text) = 358 AND instr(text, 'have thou as') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38982', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38982 after', 1, count(*) FROM troparia WHERE id = 38982 AND length(text) = 358;
-- troparia 38984 [algorithmic-yy2tt] coord-past: and followed
UPDATE troparia SET text = replace(text, 'followed', 'follow')
 WHERE id = 38984 AND length(text) = 308 AND instr(text, 'followed') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38984', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38984 after', 1, count(*) FROM troparia WHERE id = 38984 AND length(text) = 306;
-- troparia 38996 [algorithmic-yy2tt] coord-past: and followed
UPDATE troparia SET text = replace(text, 'followed', 'follow')
 WHERE id = 38996 AND length(text) = 314 AND instr(text, 'followed') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38996', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38996 after', 1, count(*) FROM troparia WHERE id = 38996 AND length(text) = 312;
-- troparia 38999 [algorithmic-yy2tt] present: thou behold
UPDATE troparia SET text = replace(text, ' behold.
', ' beholdest.
')
 WHERE id = 38999 AND length(text) = 261 AND instr(text, ' behold.
') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 38999', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 38999 after', 1, count(*) FROM troparia WHERE id = 38999 AND length(text) = 264;
-- troparia 39000 [algorithmic-yy2tt] coord-past: and followed
UPDATE troparia SET text = replace(text, 'followed', 'follow')
 WHERE id = 39000 AND length(text) = 313 AND instr(text, 'followed') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 39000', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 39000 after', 1, count(*) FROM troparia WHERE id = 39000 AND length(text) = 311;
-- troparia 39014 [algorithmic-yy2tt] object: acclaim thou; coord-past-didst: and struggled
UPDATE troparia SET text = replace(replace(text, 'struggled', 'didst struggle'), 'acclaim thou.', 'acclaim thee.')
 WHERE id = 39014 AND length(text) = 225 AND instr(text, 'struggled') > 0 AND instr(text, 'acclaim thou.') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 39014', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 39014 after', 1, count(*) FROM troparia WHERE id = 39014 AND length(text) = 230;
-- troparia 39022 [algorithmic-yy2tt] object: asking thou; oca: 2024-07-15.docx
UPDATE troparia SET text = 'O holy Prince Vladimir,
thou wast like a merchant in search of fine pearls.
By sending servants to Constantinople for the Orthodox Faith,
thou didst find Christ, the priceless Pearl.
He appointed thee to be another Paul,
washing away in baptism thy physical and spiritual blindness.
We celebrate thy memory,
asking thee to pray for all Orthodox Christians of Russia
and for us, thy spiritual children.', source = 'oca-menaion'
 WHERE id = 39022 AND text = 'Holy Prince Vladimir,
thou wast like a merchant in search of fine pearls.
By sending servants to Constantinople for the Orthodox Faith, thou didst find Christ, the priceless pearl.
He appointed thee to be another Paul,
washing away in baptism thy physical and spiritual blindness.
We celebrate thy memory,
asking thou to pray for all Orthodox Christians and for us, thy spiritual children.';
INSERT INTO _guard_tt_grammar VALUES ('troparia 39022', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 39022 after', 1, count(*) FROM troparia WHERE id = 39022 AND length(text) = 401;
-- troparia 39027 [algorithmic-yy2tt] past: thou laid
UPDATE troparia SET text = replace(text, 'thou laid down', 'thou didst lay down')
 WHERE id = 39027 AND length(text) = 329 AND instr(text, 'thou laid down') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 39027', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 39027 after', 1, count(*) FROM troparia WHERE id = 39027 AND length(text) = 334;
-- troparia 39030 [algorithmic-yy2tt] object: having thou
UPDATE troparia SET text = replace(text, 'having thou as', 'having thee as')
 WHERE id = 39030 AND length(text) = 228 AND instr(text, 'having thou as') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 39030', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 39030 after', 1, count(*) FROM troparia WHERE id = 39030 AND length(text) = 228;
-- troparia 39039 [algorithmic-yy2tt] past-ed: Thou trounced; coord-past-didst: and struggled
UPDATE troparia SET text = replace(replace(text, 'struggled', 'didst struggle'), 'soundly trounced', 'didst soundly trounce')
 WHERE id = 39039 AND length(text) = 302 AND instr(text, 'struggled') > 0 AND instr(text, 'soundly trounced') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 39039', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 39039 after', 1, count(*) FROM troparia WHERE id = 39039 AND length(text) = 312;
-- troparia 39045 [algorithmic-yy2tt] object: found thou
UPDATE troparia SET text = replace(text, 'found thou worthy', 'found thee worthy')
 WHERE id = 39045 AND length(text) = 308 AND instr(text, 'found thou worthy') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 39045', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 39045 after', 1, count(*) FROM troparia WHERE id = 39045 AND length(text) = 308;
-- troparia 39050 [algorithmic-yy2tt] past-ed: Thou entered
UPDATE troparia SET text = replace(text, 'willingly entered', 'didst willingly enter')
 WHERE id = 39050 AND length(text) = 265 AND instr(text, 'willingly entered') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 39050', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 39050 after', 1, count(*) FROM troparia WHERE id = 39050 AND length(text) = 269;
-- troparia 39054 [algorithmic-yy2tt] object: found thou
UPDATE troparia SET text = replace(text, 'found thou worthy', 'found thee worthy')
 WHERE id = 39054 AND length(text) = 308 AND instr(text, 'found thou worthy') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 39054', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 39054 after', 1, count(*) FROM troparia WHERE id = 39054 AND length(text) = 308;
-- troparia 39062 [algorithmic-yy2tt] object: enriching thou; oca: 2024-07-19.docx
UPDATE troparia SET text = 'Forsaking the beauty as well as the corruption of this world,
thou didst settle in the monastery of Saróv, O Saint.
There thou didst live an angelic life,
becoming for many the way to salvation.
Therefore, Christ has glorified thee, O Father Seraphim,
enriching thee with abundant healing and miracles.
So we cry to thee: Save us by thy prayers, venerable Seraphim, our father!', source = 'oca-menaion'
 WHERE id = 39062 AND text = 'Forsaking the beauty as well as the corruption of this world, thou didst settle in the monastery of Sarov, O Saint.
There thou didst live an angelic life,
becoming for many the way to salvation.
Therefore, Christ has glorified thee, Father Seraphim, enriching thou with abundant healing and miracles.
So we cry to thee: "Save us by thy prayers, venerable Seraphim, our father."';
INSERT INTO _guard_tt_grammar VALUES ('troparia 39062', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 39062 after', 1, count(*) FROM troparia WHERE id = 39062 AND length(text) = 377;
-- troparia 39065 [algorithmic-yy2tt] coord-past: and followed
UPDATE troparia SET text = replace(text, 'followed', 'follow')
 WHERE id = 39065 AND length(text) = 313 AND instr(text, 'followed') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 39065', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 39065 after', 1, count(*) FROM troparia WHERE id = 39065 AND length(text) = 311;
-- troparia 39067 [algorithmic-yy2tt] present: thou protect
UPDATE troparia SET text = replace(text, ' protect ', ' protectest ')
 WHERE id = 39067 AND length(text) = 321 AND instr(text, ' protect ') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 39067', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 39067 after', 1, count(*) FROM troparia WHERE id = 39067 AND length(text) = 324;
-- troparia 39068 [algorithmic-yy2tt] obj-after-have: have thou
UPDATE troparia SET text = replace(text, 'have thou as', 'have thee as')
 WHERE id = 39068 AND length(text) = 358 AND instr(text, 'have thou as') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 39068', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 39068 after', 1, count(*) FROM troparia WHERE id = 39068 AND length(text) = 358;
-- troparia 39076 [algorithmic-yy2tt] past: thou found; past-ed: thou reached
UPDATE troparia SET text = replace(replace(text, 'miraculously found', 'didst miraculously find'), 'even reached', 'didst even reach')
 WHERE id = 39076 AND length(text) = 533 AND instr(text, 'miraculously found') > 0 AND instr(text, 'even reached') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 39076', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 39076 after', 1, count(*) FROM troparia WHERE id = 39076 AND length(text) = 542;
-- troparia 39083 [algorithmic-yy2tt] present: thou pour
UPDATE troparia SET text = replace(text, 'thou pour forth', 'thou pourest forth')
 WHERE id = 39083 AND length(text) = 579 AND instr(text, 'thou pour forth') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 39083', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 39083 after', 1, count(*) FROM troparia WHERE id = 39083 AND length(text) = 582;
-- troparia 39088 [algorithmic-yy2tt] present: thou pray
UPDATE troparia SET text = replace(text, 'always pray for', 'always prayest for')
 WHERE id = 39088 AND length(text) = 348 AND instr(text, 'always pray for') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 39088', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 39088 after', 1, count(*) FROM troparia WHERE id = 39088 AND length(text) = 351;
-- troparia 39097 [algorithmic-yy2tt] present: thou desire
UPDATE troparia SET text = replace(text, ' desire.
', ' desirest.
')
 WHERE id = 39097 AND length(text) = 811 AND instr(text, ' desire.
') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 39097', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 39097 after', 1, count(*) FROM troparia WHERE id = 39097 AND length(text) = 813;
-- troparia 39101 [algorithmic-yy2tt] coord-past: and flew; coord-past: and came
UPDATE troparia SET text = replace(replace(text, 'and flew to', 'and fly to'), 'and came to', 'and come to')
 WHERE id = 39101 AND length(text) = 332 AND instr(text, 'and flew to') > 0 AND instr(text, 'and came to') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 39101', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 39101 after', 1, count(*) FROM troparia WHERE id = 39101 AND length(text) = 331;
-- troparia 39102 [algorithmic-yy2tt] coord-past: and overcame
UPDATE troparia SET text = replace(text, 'overcame', 'overcome')
 WHERE id = 39102 AND length(text) = 335 AND instr(text, 'overcame') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 39102', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 39102 after', 1, count(*) FROM troparia WHERE id = 39102 AND length(text) = 335;
-- troparia 39108 [algorithmic-yy2tt] present: thou seek
UPDATE troparia SET text = replace(text, 'thou seek forgiveness', 'thou seekest forgiveness')
 WHERE id = 39108 AND length(text) = 305 AND instr(text, 'thou seek forgiveness') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 39108', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 39108 after', 1, count(*) FROM troparia WHERE id = 39108 AND length(text) = 308;
-- troparia 39123 [algorithmic-yy2tt] coord-past: and gave
UPDATE troparia SET text = replace(text, 'valiantly gave thyself', 'valiantly give thyself')
 WHERE id = 39123 AND length(text) = 536 AND instr(text, 'valiantly gave thyself') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 39123', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 39123 after', 1, count(*) FROM troparia WHERE id = 39123 AND length(text) = 536;
-- troparia 39129 [algorithmic-yy2tt] present: thou protect
UPDATE troparia SET text = replace(text, ' protect ', ' protectest ')
 WHERE id = 39129 AND length(text) = 321 AND instr(text, ' protect ') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 39129', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 39129 after', 1, count(*) FROM troparia WHERE id = 39129 AND length(text) = 324;
-- troparia 39130 [algorithmic-yy2tt] obj-after-have: have thou
UPDATE troparia SET text = replace(text, 'have thou as', 'have thee as')
 WHERE id = 39130 AND length(text) = 358 AND instr(text, 'have thou as') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 39130', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 39130 after', 1, count(*) FROM troparia WHERE id = 39130 AND length(text) = 358;
-- troparia 39145 [algorithmic-yy2tt] present: thou remain; coord-past: and led
UPDATE troparia SET text = replace(replace(text, 'and led it', 'and lead it'), ' remain ', ' remainest ')
 WHERE id = 39145 AND length(text) = 361 AND instr(text, 'and led it') > 0 AND instr(text, ' remain ') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 39145', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 39145 after', 1, count(*) FROM troparia WHERE id = 39145 AND length(text) = 365;
-- troparia 39153 [algorithmic-yy2tt] past-ed: Thou inherited
UPDATE troparia SET text = replace(text, 'worthily inherited', 'didst worthily inherit')
 WHERE id = 39153 AND length(text) = 213 AND instr(text, 'worthily inherited') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 39153', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 39153 after', 1, count(*) FROM troparia WHERE id = 39153 AND length(text) = 217;
-- troparia 39183 [algorithmic-yy2tt] past: thou gave; present: thou shine; coord-past: and distributed
UPDATE troparia SET text = replace(replace(replace(text, 'voluntarily gave', 'didst voluntarily give'), 'distributed', 'distribute'), 'thou shine forth', 'thou shinest forth')
 WHERE id = 39183 AND length(text) = 333 AND instr(text, 'voluntarily gave') > 0 AND instr(text, 'distributed') > 0 AND instr(text, 'thou shine forth') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 39183', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 39183 after', 1, count(*) FROM troparia WHERE id = 39183 AND length(text) = 340;
-- troparia 39184 [algorithmic-yy2tt] coord-past: and followed
UPDATE troparia SET text = replace(text, 'followed', 'follow')
 WHERE id = 39184 AND length(text) = 310 AND instr(text, 'followed') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 39184', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 39184 after', 1, count(*) FROM troparia WHERE id = 39184 AND length(text) = 308;
-- troparia 39194 [algorithmic-yy2tt] coord-past: and caused
UPDATE troparia SET text = replace(text, ' caused ', ' cause ')
 WHERE id = 39194 AND length(text) = 335 AND instr(text, ' caused ') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 39194', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 39194 after', 1, count(*) FROM troparia WHERE id = 39194 AND length(text) = 334;
-- troparia 39204 [algorithmic-yy2tt] coord-past: and despised
UPDATE troparia SET text = replace(text, 'despised', 'despise')
 WHERE id = 39204 AND length(text) = 561 AND instr(text, 'despised') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 39204', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 39204 after', 1, count(*) FROM troparia WHERE id = 39204 AND length(text) = 560;
-- troparia 39208 [algorithmic-yy2tt] past: thou slew
UPDATE troparia SET text = replace(text, 'thou slew the', 'thou didst slay the')
 WHERE id = 39208 AND length(text) = 266 AND instr(text, 'thou slew the') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 39208', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 39208 after', 1, count(*) FROM troparia WHERE id = 39208 AND length(text) = 272;
-- troparia 39216 [algorithmic-yy2tt] coord-past: and established; stem: \bdidst (\w+ly )?crosse\b
UPDATE troparia SET text = replace(replace(text, ' crosse
', ' cross
'), 'established', 'establish')
 WHERE id = 39216 AND length(text) = 424 AND instr(text, ' crosse
') > 0 AND instr(text, 'established') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 39216', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 39216 after', 1, count(*) FROM troparia WHERE id = 39216 AND length(text) = 421;
-- troparia 39218 [algorithmic-yy2tt] past: thou overthrew
UPDATE troparia SET text = replace(text, 'overthrew', 'didst overthrow')
 WHERE id = 39218 AND length(text) = 209 AND instr(text, 'overthrew') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 39218', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 39218 after', 1, count(*) FROM troparia WHERE id = 39218 AND length(text) = 215;
-- troparia 39220 [algorithmic-yy2tt] past: thou overthrew
UPDATE troparia SET text = replace(text, 'overthrew', 'didst overthrow')
 WHERE id = 39220 AND length(text) = 209 AND instr(text, 'overthrew') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 39220', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 39220 after', 1, count(*) FROM troparia WHERE id = 39220 AND length(text) = 215;
-- troparia 39222 [algorithmic-yy2tt] past: thou overthrew
UPDATE troparia SET text = replace(text, 'overthrew', 'didst overthrow')
 WHERE id = 39222 AND length(text) = 209 AND instr(text, 'overthrew') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 39222', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 39222 after', 1, count(*) FROM troparia WHERE id = 39222 AND length(text) = 215;
-- troparia 39245 [algorithmic-yy2tt] coord-past: and followed
UPDATE troparia SET text = replace(text, 'followed', 'follow')
 WHERE id = 39245 AND length(text) = 302 AND instr(text, 'followed') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 39245', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 39245 after', 1, count(*) FROM troparia WHERE id = 39245 AND length(text) = 300;
-- troparia 39246 [algorithmic-yy2tt] subject-thee: behold Thee didst; oca: 2025-08-06.docx
UPDATE troparia SET text = 'On the mountain Thou wast transfigured, O Christ God,
and Thy Disciples beheld Thy glory as far as they could see it;
so that when they would behold Thee crucified,
they would understand that Thy suffering was voluntary,
and would proclaim to the world
that Thou art truly the Radiance of the Father.', source = 'oca-menaion'
 WHERE id = 39246 AND text = 'On the Mountain Thou wast Transfigured, O Christ God,
and Thy disciples beheld Thy glory as far as they could see it;
so that when they would behold Thee didst crucify,
they would understand that Thy suffering was voluntary,
and would proclaim to the world,
that Thou art truly the Radiance of the Father!';
INSERT INTO _guard_tt_grammar VALUES ('troparia 39246', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 39246 after', 1, count(*) FROM troparia WHERE id = 39246 AND length(text) = 300;
-- troparia 39248 [algorithmic-yy2tt] subject-thee: behold Thee didst; oca: 2025-08-06.docx
UPDATE troparia SET text = 'On the mountain Thou wast transfigured, O Christ God,
and Thy Disciples beheld Thy glory as far as they could see it;
so that when they would behold Thee crucified,
they would understand that Thy suffering was voluntary,
and would proclaim to the world
that Thou art truly the Radiance of the Father.', source = 'oca-menaion'
 WHERE id = 39248 AND text = 'On the Mountain Thou wast Transfigured, O Christ God,
and Thy disciples beheld Thy glory as far as they could see it;
so that when they would behold Thee didst crucify,
they would understand that Thy suffering was voluntary,
and would proclaim to the world,
that Thou art truly the Radiance of the Father!';
INSERT INTO _guard_tt_grammar VALUES ('troparia 39248', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 39248 after', 1, count(*) FROM troparia WHERE id = 39248 AND length(text) = 300;
-- troparia 39264 [algorithmic-yy2tt] coord-copula: and became
UPDATE troparia SET text = replace(text, ' became ', ' didst become ')
 WHERE id = 39264 AND length(text) = 448 AND instr(text, ' became ') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 39264', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 39264 after', 1, count(*) FROM troparia WHERE id = 39264 AND length(text) = 454;
-- troparia 39276 [algorithmic-yy2tt] subject-thee: behold Thee didst; oca: 2025-08-06.docx
UPDATE troparia SET text = 'On the mountain Thou wast transfigured, O Christ God,
and Thy Disciples beheld Thy glory as far as they could see it;
so that when they would behold Thee crucified,
they would understand that Thy suffering was voluntary,
and would proclaim to the world
that Thou art truly the Radiance of the Father.', source = 'oca-menaion'
 WHERE id = 39276 AND text = 'On the Mountain Thou wast Transfigured, O Christ God,
and Thy disciples beheld Thy glory as far as they could see it;
so that when they would behold Thee didst crucify,
they would understand that Thy suffering was voluntary,
and would proclaim to the world,
that Thou art truly the Radiance of the Father!';
INSERT INTO _guard_tt_grammar VALUES ('troparia 39276', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 39276 after', 1, count(*) FROM troparia WHERE id = 39276 AND length(text) = 300;
-- troparia 39288 [algorithmic-yy2tt] present: thou guide
UPDATE troparia SET text = replace(text, 'thou guide us', 'thou guidest us')
 WHERE id = 39288 AND length(text) = 312 AND instr(text, 'thou guide us') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 39288', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 39288 after', 1, count(*) FROM troparia WHERE id = 39288 AND length(text) = 314;
-- troparia 39291 [algorithmic-yy2tt] subject-thee: behold Thee didst; oca: 2025-08-06.docx
UPDATE troparia SET text = 'On the mountain Thou wast transfigured, O Christ God,
and Thy Disciples beheld Thy glory as far as they could see it;
so that when they would behold Thee crucified,
they would understand that Thy suffering was voluntary,
and would proclaim to the world
that Thou art truly the Radiance of the Father.', source = 'oca-menaion'
 WHERE id = 39291 AND text = 'On the Mountain Thou wast Transfigured, O Christ God,
and Thy disciples beheld Thy glory as far as they could see it;
so that when they would behold Thee didst crucify,
they would understand that Thy suffering was voluntary,
and would proclaim to the world,
that Thou art truly the Radiance of the Father!';
INSERT INTO _guard_tt_grammar VALUES ('troparia 39291', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 39291 after', 1, count(*) FROM troparia WHERE id = 39291 AND length(text) = 300;
-- troparia 39299 [algorithmic-yy2tt] coord-past: and followed
UPDATE troparia SET text = replace(text, 'followed', 'follow')
 WHERE id = 39299 AND length(text) = 329 AND instr(text, 'followed') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 39299', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 39299 after', 1, count(*) FROM troparia WHERE id = 39299 AND length(text) = 327;
-- troparia 39303 [algorithmic-yy2tt] past: thou slew
UPDATE troparia SET text = replace(text, 'thou slew the', 'thou didst slay the')
 WHERE id = 39303 AND length(text) = 265 AND instr(text, 'thou slew the') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 39303', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 39303 after', 1, count(*) FROM troparia WHERE id = 39303 AND length(text) = 271;
-- troparia 39306 [algorithmic-yy2tt] subject-thee: behold Thee didst; oca: 2025-08-06.docx
UPDATE troparia SET text = 'On the mountain Thou wast transfigured, O Christ God,
and Thy Disciples beheld Thy glory as far as they could see it;
so that when they would behold Thee crucified,
they would understand that Thy suffering was voluntary,
and would proclaim to the world
that Thou art truly the Radiance of the Father.', source = 'oca-menaion'
 WHERE id = 39306 AND text = 'On the Mountain Thou wast Transfigured, O Christ God,
and Thy disciples beheld Thy glory as far as they could see it;
so that when they would behold Thee didst crucify,
they would understand that Thy suffering was voluntary,
and would proclaim to the world,
that Thou art truly the Radiance of the Father!';
INSERT INTO _guard_tt_grammar VALUES ('troparia 39306', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 39306 after', 1, count(*) FROM troparia WHERE id = 39306 AND length(text) = 300;
-- troparia 39310 [algorithmic-yy2tt] subject-thee: behold Thee didst; oca: 2025-08-06.docx
UPDATE troparia SET text = 'On the mountain Thou wast transfigured, O Christ God,
and Thy Disciples beheld Thy glory as far as they could see it;
so that when they would behold Thee crucified,
they would understand that Thy suffering was voluntary,
and would proclaim to the world
that Thou art truly the Radiance of the Father.', source = 'oca-menaion'
 WHERE id = 39310 AND text = 'On the Mountain Thou wast Transfigured, O Christ God,
and Thy disciples beheld Thy glory as far as they could see it;
so that when they would behold Thee didst crucify,
they would understand that Thy suffering was voluntary,
and would proclaim to the world,
that Thou art truly the Radiance of the Father!';
INSERT INTO _guard_tt_grammar VALUES ('troparia 39310', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 39310 after', 1, count(*) FROM troparia WHERE id = 39310 AND length(text) = 300;
-- troparia 39312 [algorithmic-yy2tt] coord-past: and said
UPDATE troparia SET text = replace(text, 'and said:
I', 'and say:
I')
 WHERE id = 39312 AND length(text) = 243 AND instr(text, 'and said:
I') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 39312', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 39312 after', 1, count(*) FROM troparia WHERE id = 39312 AND length(text) = 242;
-- troparia 39321 [algorithmic-yy2tt] subject-thee: behold Thee didst; oca: 2025-08-06.docx
UPDATE troparia SET text = 'On the mountain Thou wast transfigured, O Christ God,
and Thy Disciples beheld Thy glory as far as they could see it;
so that when they would behold Thee crucified,
they would understand that Thy suffering was voluntary,
and would proclaim to the world
that Thou art truly the Radiance of the Father.', source = 'oca-menaion'
 WHERE id = 39321 AND text = 'On the Mountain Thou wast Transfigured, O Christ God,
and Thy disciples beheld Thy glory as far as they could see it;
so that when they would behold Thee didst crucify,
they would understand that Thy suffering was voluntary,
and would proclaim to the world,
that Thou art truly the Radiance of the Father!';
INSERT INTO _guard_tt_grammar VALUES ('troparia 39321', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 39321 after', 1, count(*) FROM troparia WHERE id = 39321 AND length(text) = 300;
-- troparia 39323 [algorithmic-yy2tt] coord-past: and showed
UPDATE troparia SET text = replace(text, ' showed ', ' show ')
 WHERE id = 39323 AND length(text) = 343 AND instr(text, ' showed ') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 39323', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 39323 after', 1, count(*) FROM troparia WHERE id = 39323 AND length(text) = 341;
-- troparia 39329 [algorithmic-yy2tt] object: wound thou
UPDATE troparia SET text = replace(text, 'wound thou.
O', 'wound thee.
O')
 WHERE id = 39329 AND length(text) = 479 AND instr(text, 'wound thou.
O') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 39329', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 39329 after', 1, count(*) FROM troparia WHERE id = 39329 AND length(text) = 479;
-- troparia 39334 [algorithmic-yy2tt] obj-after-have: have thou
UPDATE troparia SET text = replace(text, 'have thou as', 'have thee as')
 WHERE id = 39334 AND length(text) = 370 AND instr(text, 'have thou as') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 39334', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 39334 after', 1, count(*) FROM troparia WHERE id = 39334 AND length(text) = 370;
-- troparia 39335 [algorithmic-yy2tt] subject-thee: behold Thee didst; oca: 2025-08-06.docx
UPDATE troparia SET text = 'On the mountain Thou wast transfigured, O Christ God,
and Thy Disciples beheld Thy glory as far as they could see it;
so that when they would behold Thee crucified,
they would understand that Thy suffering was voluntary,
and would proclaim to the world
that Thou art truly the Radiance of the Father.', source = 'oca-menaion'
 WHERE id = 39335 AND text = 'On the Mountain Thou wast Transfigured, O Christ God,
and Thy disciples beheld Thy glory as far as they could see it;
so that when they would behold Thee didst crucify,
they would understand that Thy suffering was voluntary,
and would proclaim to the world,
that Thou art truly the Radiance of the Father!';
INSERT INTO _guard_tt_grammar VALUES ('troparia 39335', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 39335 after', 1, count(*) FROM troparia WHERE id = 39335 AND length(text) = 300;
-- troparia 39339 [algorithmic-yy2tt] coord-past: and followed
UPDATE troparia SET text = replace(text, 'followed', 'follow')
 WHERE id = 39339 AND length(text) = 308 AND instr(text, 'followed') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 39339', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 39339 after', 1, count(*) FROM troparia WHERE id = 39339 AND length(text) = 306;
-- troparia 39341 [algorithmic-yy2tt] present: thou abide
UPDATE troparia SET text = replace(text, 'now abide in', 'now abidest in')
 WHERE id = 39341 AND length(text) = 311 AND instr(text, 'now abide in') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 39341', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 39341 after', 1, count(*) FROM troparia WHERE id = 39341 AND length(text) = 313;
-- troparia 39343 [algorithmic-yy2tt] present: thou abide
UPDATE troparia SET text = replace(text, 'now abide in', 'now abidest in')
 WHERE id = 39343 AND length(text) = 311 AND instr(text, 'now abide in') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 39343', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 39343 after', 1, count(*) FROM troparia WHERE id = 39343 AND length(text) = 313;
-- troparia 39359 [algorithmic-yy2tt] stem: \bdidst (\w+ly )?passe\b
UPDATE troparia SET text = replace(text, 'didst passe into', 'didst pass into')
 WHERE id = 39359 AND length(text) = 228 AND instr(text, 'didst passe into') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 39359', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 39359 after', 1, count(*) FROM troparia WHERE id = 39359 AND length(text) = 227;
-- troparia 39364 [algorithmic-yy2tt] coord-past: and became
UPDATE troparia SET text = replace(text, ' became ', ' become ')
 WHERE id = 39364 AND length(text) = 228 AND instr(text, ' became ') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 39364', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 39364 after', 1, count(*) FROM troparia WHERE id = 39364 AND length(text) = 228;
-- troparia 39384 [algorithmic-yy2tt] present: thou pray
UPDATE troparia SET text = replace(text, 'zealously pray with', 'zealously prayest with')
 WHERE id = 39384 AND length(text) = 252 AND instr(text, 'zealously pray with') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 39384', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 39384 after', 1, count(*) FROM troparia WHERE id = 39384 AND length(text) = 255;
-- troparia 39397 [algorithmic-yy2tt] coord-past: and received
UPDATE troparia SET text = replace(text, 'received', 'receive')
 WHERE id = 39397 AND length(text) = 382 AND instr(text, 'received') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 39397', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 39397 after', 1, count(*) FROM troparia WHERE id = 39397 AND length(text) = 381;
-- troparia 39410 [algorithmic-yy2tt] stem: \bdidst (\w+ly )?persever\b
UPDATE troparia SET text = replace(text, 'persever', 'persevere')
 WHERE id = 39410 AND length(text) = 261 AND instr(text, 'persever') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 39410', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 39410 after', 1, count(*) FROM troparia WHERE id = 39410 AND length(text) = 262;
-- troparia 39422 [algorithmic-yy2tt] present: Thou sing
UPDATE troparia SET text = replace(text, 'Thou sing without', 'Thou singest without')
 WHERE id = 39422 AND length(text) = 296 AND instr(text, 'Thou sing without') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 39422', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 39422 after', 1, count(*) FROM troparia WHERE id = 39422 AND length(text) = 299;
-- troparia 39430 [algorithmic-yy2tt] present: thou intercede
UPDATE troparia SET text = replace(text, 'intercede', 'intercedest')
 WHERE id = 39430 AND length(text) = 298 AND instr(text, 'intercede') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 39430', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 39430 after', 1, count(*) FROM troparia WHERE id = 39430 AND length(text) = 300;
-- troparia 39436 [algorithmic-yy2tt] coord-past: and became
UPDATE troparia SET text = replace(text, ' became ', ' become ')
 WHERE id = 39436 AND length(text) = 323 AND instr(text, ' became ') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 39436', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 39436 after', 1, count(*) FROM troparia WHERE id = 39436 AND length(text) = 323;
-- troparia 39451 [algorithmic-yy2tt] coord-past: and settled; coord-past: and built
UPDATE troparia SET text = replace(replace(text, ' settled ', ' settle '), 'and built a', 'and build a')
 WHERE id = 39451 AND length(text) = 617 AND instr(text, ' settled ') > 0 AND instr(text, 'and built a') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 39451', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 39451 after', 1, count(*) FROM troparia WHERE id = 39451 AND length(text) = 616;
-- troparia 39453 [algorithmic-yy2tt] present: thou stand
UPDATE troparia SET text = replace(text, 'always stand before', 'always standest before')
 WHERE id = 39453 AND length(text) = 328 AND instr(text, 'always stand before') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 39453', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 39453 after', 1, count(*) FROM troparia WHERE id = 39453 AND length(text) = 331;
-- troparia 39457 [algorithmic-yy2tt] past: thou slew
UPDATE troparia SET text = replace(text, 'thou slew the', 'thou didst slay the')
 WHERE id = 39457 AND length(text) = 296 AND instr(text, 'thou slew the') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 39457', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 39457 after', 1, count(*) FROM troparia WHERE id = 39457 AND length(text) = 302;
-- troparia 39459 [algorithmic-yy2tt] object: pray thou
UPDATE troparia SET text = replace(text, 'pray thou, O', 'pray thee, O')
 WHERE id = 39459 AND length(text) = 453 AND instr(text, 'pray thou, O') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 39459', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 39459 after', 1, count(*) FROM troparia WHERE id = 39459 AND length(text) = 453;
-- troparia 39460 [algorithmic-yy2tt] present: thou disperse
UPDATE troparia SET text = replace(text, 'disperse', 'dispersest')
 WHERE id = 39460 AND length(text) = 454 AND instr(text, 'disperse') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 39460', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 39460 after', 1, count(*) FROM troparia WHERE id = 39460 AND length(text) = 456;
-- troparia 39467 [algorithmic-yy2tt] coord-past: and showed
UPDATE troparia SET text = replace(text, ' showed ', ' show ')
 WHERE id = 39467 AND length(text) = 349 AND instr(text, ' showed ') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 39467', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 39467 after', 1, count(*) FROM troparia WHERE id = 39467 AND length(text) = 347;
-- troparia 39471 [algorithmic-yy2tt] present: thou intercede
UPDATE troparia SET text = replace(text, 'intercede', 'intercedest')
 WHERE id = 39471 AND length(text) = 245 AND instr(text, 'intercede') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 39471', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 39471 after', 1, count(*) FROM troparia WHERE id = 39471 AND length(text) = 247;
-- troparia 39479 [algorithmic-yy2tt] present: thou gladden
UPDATE troparia SET text = replace(text, ' gladden ', ' gladdenest ')
 WHERE id = 39479 AND length(text) = 319 AND instr(text, ' gladden ') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 39479', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 39479 after', 1, count(*) FROM troparia WHERE id = 39479 AND length(text) = 322;
-- troparia 39492 [algorithmic-yy2tt] present: Thou guide; object: venerate thou
UPDATE troparia SET text = replace(replace(text, 'Thou guide to', 'Thou guidest to'), 'venerate thou,
O', 'venerate thee,
O')
 WHERE id = 39492 AND length(text) = 164 AND instr(text, 'Thou guide to') > 0 AND instr(text, 'venerate thou,
O') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 39492', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 39492 after', 1, count(*) FROM troparia WHERE id = 39492 AND length(text) = 166;
-- troparia 39500 [algorithmic-yy2tt] past: thou forsook
UPDATE troparia SET text = replace(text, 'diligently forsook', 'didst diligently forsake')
 WHERE id = 39500 AND length(text) = 234 AND instr(text, 'diligently forsook') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 39500', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 39500 after', 1, count(*) FROM troparia WHERE id = 39500 AND length(text) = 240;
-- troparia 39504 [algorithmic-yy2tt] coord-past: and endured
UPDATE troparia SET text = replace(text, ' endured ', ' endure ')
 WHERE id = 39504 AND length(text) = 223 AND instr(text, ' endured ') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 39504', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 39504 after', 1, count(*) FROM troparia WHERE id = 39504 AND length(text) = 222;
-- troparia 39509 [algorithmic-yy2tt] coord-past: and followed
UPDATE troparia SET text = replace(text, 'followed', 'follow')
 WHERE id = 39509 AND length(text) = 327 AND instr(text, 'followed') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 39509', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 39509 after', 1, count(*) FROM troparia WHERE id = 39509 AND length(text) = 325;
-- troparia 39524 [algorithmic-yy2tt] past-ed: thou enclosed
UPDATE troparia SET text = replace(text, 'often enclosed', 'didst often enclose')
 WHERE id = 39524 AND length(text) = 699 AND instr(text, 'often enclosed') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 39524', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 39524 after', 1, count(*) FROM troparia WHERE id = 39524 AND length(text) = 704;
-- troparia 39528 [algorithmic-yy2tt] manual: that we who honor thee mayest be
UPDATE troparia SET text = replace(text, ' mayest ', ' may ')
 WHERE id = 39528 AND length(text) = 423 AND instr(text, ' mayest ') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 39528', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 39528 after', 1, count(*) FROM troparia WHERE id = 39528 AND length(text) = 420;
-- troparia 39537 [algorithmic-yy2tt] coord-past: and silenced
UPDATE troparia SET text = replace(text, 'silenced', 'silence')
 WHERE id = 39537 AND length(text) = 279 AND instr(text, 'silenced') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 39537', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 39537 after', 1, count(*) FROM troparia WHERE id = 39537 AND length(text) = 278;
-- troparia 39551 [algorithmic-yy2tt] object: remember thou; object: ask thou
UPDATE troparia SET text = replace(replace(text, 'remember thou in', 'remember thee in'), 'ask thou to', 'ask thee to')
 WHERE id = 39551 AND length(text) = 390 AND instr(text, 'remember thou in') > 0 AND instr(text, 'ask thou to') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 39551', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 39551 after', 1, count(*) FROM troparia WHERE id = 39551 AND length(text) = 390;
-- troparia 39552 [algorithmic-yy2tt] object: remembering thou
UPDATE troparia SET text = replace(text, 'remembering thou.
He', 'remembering thee.
He')
 WHERE id = 39552 AND length(text) = 396 AND instr(text, 'remembering thou.
He') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 39552', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 39552 after', 1, count(*) FROM troparia WHERE id = 39552 AND length(text) = 396;
-- troparia 39555 [algorithmic-yy2tt] object: seeing thou
UPDATE troparia SET text = replace(text, 'seeing thou struggle', 'seeing thee struggle')
 WHERE id = 39555 AND length(text) = 472 AND instr(text, 'seeing thou struggle') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 39555', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 39555 after', 1, count(*) FROM troparia WHERE id = 39555 AND length(text) = 472;
-- troparia 39560 [algorithmic-yy2tt] past-ed: thou vanquished
UPDATE troparia SET text = replace(text, 'completely vanquished', 'didst completely vanquish')
 WHERE id = 39560 AND length(text) = 306 AND instr(text, 'completely vanquished') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 39560', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 39560 after', 1, count(*) FROM troparia WHERE id = 39560 AND length(text) = 310;
-- troparia 39561 [algorithmic-yy2tt] coord-past: and followed
UPDATE troparia SET text = replace(text, 'followed', 'follow')
 WHERE id = 39561 AND length(text) = 329 AND instr(text, 'followed') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 39561', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 39561 after', 1, count(*) FROM troparia WHERE id = 39561 AND length(text) = 327;
-- troparia 39579 [algorithmic-yy2tt] obj-after-have: have thou
UPDATE troparia SET text = replace(text, 'have thou as', 'have thee as')
 WHERE id = 39579 AND length(text) = 279 AND instr(text, 'have thou as') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 39579', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 39579 after', 1, count(*) FROM troparia WHERE id = 39579 AND length(text) = 279;
-- troparia 39587 [algorithmic-yy2tt] coord-past: and dwelt
UPDATE troparia SET text = replace(text, 'and dwelt day', 'and dwell day')
 WHERE id = 39587 AND length(text) = 608 AND instr(text, 'and dwelt day') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 39587', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 39587 after', 1, count(*) FROM troparia WHERE id = 39587 AND length(text) = 608;
-- troparia 39588 [algorithmic-yy2tt] coord-past: and became
UPDATE troparia SET text = replace(text, ' became ', ' become ')
 WHERE id = 39588 AND length(text) = 294 AND instr(text, ' became ') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 39588', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 39588 after', 1, count(*) FROM troparia WHERE id = 39588 AND length(text) = 294;
-- troparia 39599 [algorithmic-yy2tt] coord-past: and presented
UPDATE troparia SET text = replace(text, 'presented', 'present')
 WHERE id = 39599 AND length(text) = 210 AND instr(text, 'presented') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 39599', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 39599 after', 1, count(*) FROM troparia WHERE id = 39599 AND length(text) = 208;
-- troparia 39619 [algorithmic-yy2tt] present: thou gush
UPDATE troparia SET text = replace(text, 'thou gush forth', 'thou gushest forth')
 WHERE id = 39619 AND length(text) = 359 AND instr(text, 'thou gush forth') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 39619', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 39619 after', 1, count(*) FROM troparia WHERE id = 39619 AND length(text) = 362;
-- troparia 39626 [algorithmic-yy2tt] inverted-aux: are thou
UPDATE troparia SET text = replace(text, 'Blessed are thou,', 'Blessed art thou,')
 WHERE id = 39626 AND length(text) = 436 AND instr(text, 'Blessed are thou,') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 39626', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 39626 after', 1, count(*) FROM troparia WHERE id = 39626 AND length(text) = 436;
-- troparia 39637 [algorithmic-yy2tt] coord-past: and suffered
UPDATE troparia SET text = replace(text, 'suffered', 'suffer')
 WHERE id = 39637 AND length(text) = 237 AND instr(text, 'suffered') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 39637', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 39637 after', 1, count(*) FROM troparia WHERE id = 39637 AND length(text) = 235;
-- troparia 39648 [algorithmic-yy2tt] coord-copula: and took
UPDATE troparia SET text = replace(text, 'and took up', 'and didst take up')
 WHERE id = 39648 AND length(text) = 217 AND instr(text, 'and took up') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 39648', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 39648 after', 1, count(*) FROM troparia WHERE id = 39648 AND length(text) = 223;
-- troparia 39655 [algorithmic-yy2tt] coord-past: and followed
UPDATE troparia SET text = replace(text, 'followed', 'follow')
 WHERE id = 39655 AND length(text) = 329 AND instr(text, 'followed') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 39655', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 39655 after', 1, count(*) FROM troparia WHERE id = 39655 AND length(text) = 327;
-- troparia 39685 [algorithmic-yy2tt] present: thou rejoice
UPDATE troparia SET text = replace(text, ' rejoice ', ' rejoicest ')
 WHERE id = 39685 AND length(text) = 297 AND instr(text, ' rejoice ') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 39685', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 39685 after', 1, count(*) FROM troparia WHERE id = 39685 AND length(text) = 299;
-- troparia 39702 [algorithmic-yy2tt] coord-past: and followed
UPDATE troparia SET text = replace(text, 'followed', 'follow')
 WHERE id = 39702 AND length(text) = 307 AND instr(text, 'followed') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 39702', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 39702 after', 1, count(*) FROM troparia WHERE id = 39702 AND length(text) = 305;
-- troparia 39703 [algorithmic-yy2tt] coord-past: and became
UPDATE troparia SET text = replace(text, ' became ', ' become ')
 WHERE id = 39703 AND length(text) = 229 AND instr(text, ' became ') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 39703', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 39703 after', 1, count(*) FROM troparia WHERE id = 39703 AND length(text) = 229;
-- troparia 39721 [algorithmic-yy2tt] object: receiving thou
UPDATE troparia SET text = replace(text, 'receiving thou as', 'receiving thee as')
 WHERE id = 39721 AND length(text) = 176 AND instr(text, 'receiving thou as') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 39721', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 39721 after', 1, count(*) FROM troparia WHERE id = 39721 AND length(text) = 176;
-- troparia 39730 [algorithmic-yy2tt] present: thou protect
UPDATE troparia SET text = replace(text, ' protect ', ' protectest ')
 WHERE id = 39730 AND length(text) = 297 AND instr(text, ' protect ') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 39730', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 39730 after', 1, count(*) FROM troparia WHERE id = 39730 AND length(text) = 300;
-- troparia 39731 [algorithmic-yy2tt] obj-after-have: have thou
UPDATE troparia SET text = replace(text, 'have thou as', 'have thee as')
 WHERE id = 39731 AND length(text) = 376 AND instr(text, 'have thou as') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 39731', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 39731 after', 1, count(*) FROM troparia WHERE id = 39731 AND length(text) = 376;
-- troparia 39733 [algorithmic-yy2tt] coord-past: and followed
UPDATE troparia SET text = replace(text, 'followed', 'follow')
 WHERE id = 39733 AND length(text) = 305 AND instr(text, 'followed') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 39733', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 39733 after', 1, count(*) FROM troparia WHERE id = 39733 AND length(text) = 303;
-- troparia 39735 [algorithmic-yy2tt] coord-past: and followed
UPDATE troparia SET text = replace(text, 'followed', 'follow')
 WHERE id = 39735 AND length(text) = 307 AND instr(text, 'followed') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 39735', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 39735 after', 1, count(*) FROM troparia WHERE id = 39735 AND length(text) = 305;
-- troparia 39737 [algorithmic-yy2tt] present: thou teach
UPDATE troparia SET text = replace(text, 'thou teach all', 'thou teachest all')
 WHERE id = 39737 AND length(text) = 223 AND instr(text, 'thou teach all') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 39737', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 39737 after', 1, count(*) FROM troparia WHERE id = 39737 AND length(text) = 226;
-- troparia 39759 [algorithmic-yy2tt] present: thou help
UPDATE troparia SET text = replace(text, 'thou help both', 'thou helpest both')
 WHERE id = 39759 AND length(text) = 249 AND instr(text, 'thou help both') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 39759', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 39759 after', 1, count(*) FROM troparia WHERE id = 39759 AND length(text) = 252;
-- troparia 39763 [algorithmic-yy2tt] present: thou make
UPDATE troparia SET text = replace(text, 'thou make us', 'thou makest us')
 WHERE id = 39763 AND length(text) = 367 AND instr(text, 'thou make us') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 39763', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 39763 after', 1, count(*) FROM troparia WHERE id = 39763 AND length(text) = 369;
-- troparia 39792 [algorithmic-yy2tt] obj-after-have: have thou; present: thou pour
UPDATE troparia SET text = replace(replace(text, 'have thou as', 'have thee as'), 'thou pour forth', 'thou pourest forth')
 WHERE id = 39792 AND length(text) = 169 AND instr(text, 'have thou as') > 0 AND instr(text, 'thou pour forth') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 39792', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 39792 after', 1, count(*) FROM troparia WHERE id = 39792 AND length(text) = 172;
-- troparia 39795 [algorithmic-yy2tt] object: revere thou
UPDATE troparia SET text = replace(text, 'revere thou with', 'revere thee with')
 WHERE id = 39795 AND length(text) = 375 AND instr(text, 'revere thou with') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 39795', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 39795 after', 1, count(*) FROM troparia WHERE id = 39795 AND length(text) = 375;
-- troparia 39800 [algorithmic-yy2tt] coord-past: and followed
UPDATE troparia SET text = replace(text, 'followed', 'follow')
 WHERE id = 39800 AND length(text) = 306 AND instr(text, 'followed') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 39800', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 39800 after', 1, count(*) FROM troparia WHERE id = 39800 AND length(text) = 304;
-- troparia 39801 [algorithmic-yy2tt] object: hymn thou
UPDATE troparia SET text = replace(text, 'hymn thou,
for', 'hymn thee,
for')
 WHERE id = 39801 AND length(text) = 279 AND instr(text, 'hymn thou,
for') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 39801', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 39801 after', 1, count(*) FROM troparia WHERE id = 39801 AND length(text) = 279;
-- troparia 39805 [algorithmic-yy2tt] past: thou kept
UPDATE troparia SET text = replace(text, 'eagerly kept', 'didst eagerly keep')
 WHERE id = 39805 AND length(text) = 235 AND instr(text, 'eagerly kept') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 39805', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 39805 after', 1, count(*) FROM troparia WHERE id = 39805 AND length(text) = 241;
-- troparia 39810 [algorithmic-yy2tt] object: revere thou; coord-past: and proclaimed
UPDATE troparia SET text = replace(replace(text, 'proclaimed', 'proclaim'), 'revere thou.', 'revere thee.')
 WHERE id = 39810 AND length(text) = 400 AND instr(text, 'proclaimed') > 0 AND instr(text, 'revere thou.') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 39810', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 39810 after', 1, count(*) FROM troparia WHERE id = 39810 AND length(text) = 398;
-- troparia 39813 [algorithmic-yy2tt] coord-past: and followed
UPDATE troparia SET text = replace(text, 'followed', 'follow')
 WHERE id = 39813 AND length(text) = 307 AND instr(text, 'followed') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 39813', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 39813 after', 1, count(*) FROM troparia WHERE id = 39813 AND length(text) = 305;
-- troparia 39860 [algorithmic-yy2tt] coord-past: and followed
UPDATE troparia SET text = replace(text, 'followed', 'follow')
 WHERE id = 39860 AND length(text) = 308 AND instr(text, 'followed') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 39860', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 39860 after', 1, count(*) FROM troparia WHERE id = 39860 AND length(text) = 306;
-- troparia 39868 [algorithmic-yy2tt] past-ed: thou vanquished
UPDATE troparia SET text = replace(text, 'completely vanquished', 'didst completely vanquish')
 WHERE id = 39868 AND length(text) = 286 AND instr(text, 'completely vanquished') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 39868', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 39868 after', 1, count(*) FROM troparia WHERE id = 39868 AND length(text) = 290;
-- troparia 39870 [algorithmic-yy2tt] present: thou shine
UPDATE troparia SET text = replace(text, 'thou shine in', 'thou shinest in')
 WHERE id = 39870 AND length(text) = 356 AND instr(text, 'thou shine in') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 39870', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 39870 after', 1, count(*) FROM troparia WHERE id = 39870 AND length(text) = 358;
-- troparia 39872 [algorithmic-yy2tt] who-agree: have
UPDATE troparia SET text = replace(text, 'who have seen', 'who hast seen')
 WHERE id = 39872 AND length(text) = 432 AND instr(text, 'who have seen') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 39872', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 39872 after', 1, count(*) FROM troparia WHERE id = 39872 AND length(text) = 432;
-- troparia 39873 [algorithmic-yy2tt] coord-past: and withdrew
UPDATE troparia SET text = replace(text, 'withdrew', 'withdraw')
 WHERE id = 39873 AND length(text) = 605 AND instr(text, 'withdrew') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 39873', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 39873 after', 1, count(*) FROM troparia WHERE id = 39873 AND length(text) = 605;
-- troparia 39876 [algorithmic-yy2tt] present: thou drive; who-agree: wipe; coord-present: and end
UPDATE troparia SET text = replace(replace(replace(text, 'who wipe away', 'who wipest away'), 'thou drive away', 'thou drivest away'), 'and end the', 'and endest the')
 WHERE id = 39876 AND length(text) = 274 AND instr(text, 'who wipe away') > 0 AND instr(text, 'thou drive away') > 0 AND instr(text, 'and end the') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 39876', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 39876 after', 1, count(*) FROM troparia WHERE id = 39876 AND length(text) = 281;
-- troparia 39880 [algorithmic-yy2tt] present: thou wash; stem: \bdidst (\w+ly )?combin\b
UPDATE troparia SET text = replace(replace(text, ' combin ', ' combine '), 'thou wash the', 'thou washest the')
 WHERE id = 39880 AND length(text) = 357 AND instr(text, ' combin ') > 0 AND instr(text, 'thou wash the') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 39880', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 39880 after', 1, count(*) FROM troparia WHERE id = 39880 AND length(text) = 361;
-- troparia 39887 [algorithmic-yy2tt] present: Thou pour; coord-aux: and are
UPDATE troparia SET text = replace(replace(text, 'Thou pour forth', 'Thou pourest forth'), 'and are a', 'and art a')
 WHERE id = 39887 AND length(text) = 201 AND instr(text, 'Thou pour forth') > 0 AND instr(text, 'and are a') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 39887', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 39887 after', 1, count(*) FROM troparia WHERE id = 39887 AND length(text) = 204;
-- troparia 39889 [algorithmic-yy2tt] coord-past: and came
UPDATE troparia SET text = replace(text, 'and came unto', 'and come unto')
 WHERE id = 39889 AND length(text) = 273 AND instr(text, 'and came unto') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 39889', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 39889 after', 1, count(*) FROM troparia WHERE id = 39889 AND length(text) = 273;
-- troparia 39890 [algorithmic-yy2tt] subject-thee: love thee didst; coord-past: and settled; coord-past: and received
UPDATE troparia SET text = replace(replace(replace(text, 'love thee didst', 'love thou didst'), ' settled ', ' settle '), 'received', 'receive')
 WHERE id = 39890 AND length(text) = 324 AND instr(text, 'love thee didst') > 0 AND instr(text, ' settled ') > 0 AND instr(text, 'received') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 39890', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 39890 after', 1, count(*) FROM troparia WHERE id = 39890 AND length(text) = 322;
-- troparia 39896 [algorithmic-yy2tt] present: thou intercede
UPDATE troparia SET text = replace(text, 'intercede', 'intercedest')
 WHERE id = 39896 AND length(text) = 297 AND instr(text, 'intercede') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 39896', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 39896 after', 1, count(*) FROM troparia WHERE id = 39896 AND length(text) = 299;
-- troparia 39902 [algorithmic-yy2tt] coord-past: and followed
UPDATE troparia SET text = replace(text, 'followed', 'follow')
 WHERE id = 39902 AND length(text) = 329 AND instr(text, 'followed') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 39902', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 39902 after', 1, count(*) FROM troparia WHERE id = 39902 AND length(text) = 327;
-- troparia 39903 [algorithmic-yy2tt] coord-past: and followed
UPDATE troparia SET text = replace(text, 'followed', 'follow')
 WHERE id = 39903 AND length(text) = 312 AND instr(text, 'followed') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 39903', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 39903 after', 1, count(*) FROM troparia WHERE id = 39903 AND length(text) = 310;
-- troparia 39904 [algorithmic-yy2tt] coord-past-didst: and fought
UPDATE troparia SET text = replace(text, ' fought ', ' didst fight ')
 WHERE id = 39904 AND length(text) = 152 AND instr(text, ' fought ') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 39904', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 39904 after', 1, count(*) FROM troparia WHERE id = 39904 AND length(text) = 157;
-- troparia 39909 [algorithmic-yy2tt] past: Thou foretold
UPDATE troparia SET text = replace(text, 'foretold', 'didst foretell')
 WHERE id = 39909 AND length(text) = 236 AND instr(text, 'foretold') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 39909', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 39909 after', 1, count(*) FROM troparia WHERE id = 39909 AND length(text) = 242;
-- troparia 39918 [algorithmic-yy2tt] coord-past: and followed
UPDATE troparia SET text = replace(text, 'followed', 'follow')
 WHERE id = 39918 AND length(text) = 310 AND instr(text, 'followed') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 39918', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 39918 after', 1, count(*) FROM troparia WHERE id = 39918 AND length(text) = 308;
-- troparia 39920 [algorithmic-yy2tt] present: thou possess
UPDATE troparia SET text = replace(text, ' possess ', ' possessest ')
 WHERE id = 39920 AND length(text) = 260 AND instr(text, ' possess ') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 39920', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 39920 after', 1, count(*) FROM troparia WHERE id = 39920 AND length(text) = 263;
-- troparia 39925 [algorithmic-yy2tt] object: bless thou
UPDATE troparia SET text = replace(text, 'bless thou, O', 'bless thee, O')
 WHERE id = 39925 AND length(text) = 328 AND instr(text, 'bless thou, O') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 39925', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 39925 after', 1, count(*) FROM troparia WHERE id = 39925 AND length(text) = 328;
-- troparia 39926 [algorithmic-yy2tt] vocative: thou, O Michael, are
UPDATE troparia SET text = replace(text, 'Michael, are first', 'Michael, art first')
 WHERE id = 39926 AND length(text) = 367 AND instr(text, 'Michael, are first') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 39926', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 39926 after', 1, count(*) FROM troparia WHERE id = 39926 AND length(text) = 367;
-- troparia 39931 [algorithmic-yy2tt] present: thou intercede
UPDATE troparia SET text = replace(text, 'intercede', 'intercedest')
 WHERE id = 39931 AND length(text) = 296 AND instr(text, 'intercede') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 39931', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 39931 after', 1, count(*) FROM troparia WHERE id = 39931 AND length(text) = 298;
-- troparia 39952 [algorithmic-yy2tt] coord-past: and reached; coord-past: and adorned
UPDATE troparia SET text = replace(replace(text, ' reached ', ' reach '), ' adorned ', ' adorn ')
 WHERE id = 39952 AND length(text) = 938 AND instr(text, ' reached ') > 0 AND instr(text, ' adorned ') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 39952', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 39952 after', 1, count(*) FROM troparia WHERE id = 39952 AND length(text) = 934;
-- troparia 39953 [algorithmic-yy2tt] coord-past: and built
UPDATE troparia SET text = replace(text, 'and built a', 'and build a')
 WHERE id = 39953 AND length(text) = 743 AND instr(text, 'and built a') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 39953', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 39953 after', 1, count(*) FROM troparia WHERE id = 39953 AND length(text) = 743;
-- troparia 39954 [algorithmic-yy2tt] past-ed: thou entered; coord-copula: and enlightened
UPDATE troparia SET text = replace(replace(text, 'spiritually entered', 'didst spiritually enter'), 'enlightened', 'didst enlighten')
 WHERE id = 39954 AND length(text) = 289 AND instr(text, 'spiritually entered') > 0 AND instr(text, 'enlightened') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 39954', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 39954 after', 1, count(*) FROM troparia WHERE id = 39954 AND length(text) = 297;
-- troparia 39955 [algorithmic-yy2tt] coord-past: and finished
UPDATE troparia SET text = replace(text, 'finished', 'finish')
 WHERE id = 39955 AND length(text) = 322 AND instr(text, 'finished') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 39955', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 39955 after', 1, count(*) FROM troparia WHERE id = 39955 AND length(text) = 320;
-- troparia 39958 [algorithmic-yy2tt] object: revere thou; coord-past: and served
UPDATE troparia SET text = replace(replace(text, ' served ', ' serve '), 'revere thou with', 'revere thee with')
 WHERE id = 39958 AND length(text) = 175 AND instr(text, ' served ') > 0 AND instr(text, 'revere thou with') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 39958', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 39958 after', 1, count(*) FROM troparia WHERE id = 39958 AND length(text) = 174;
-- troparia 39975 [algorithmic-yy2tt] coord-past: and followed
UPDATE troparia SET text = replace(text, 'followed', 'follow')
 WHERE id = 39975 AND length(text) = 298 AND instr(text, 'followed') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 39975', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 39975 after', 1, count(*) FROM troparia WHERE id = 39975 AND length(text) = 296;
-- troparia 39978 [algorithmic-yy2tt] present: thou pour; coord-past: and contended
UPDATE troparia SET text = replace(replace(text, 'contended', 'contend'), 'thou pour forth', 'thou pourest forth')
 WHERE id = 39978 AND length(text) = 271 AND instr(text, 'contended') > 0 AND instr(text, 'thou pour forth') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 39978', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 39978 after', 1, count(*) FROM troparia WHERE id = 39978 AND length(text) = 272;
-- troparia 39988 [algorithmic-yy2tt] past: thou slew
UPDATE troparia SET text = replace(text, 'thou slew the', 'thou didst slay the')
 WHERE id = 39988 AND length(text) = 266 AND instr(text, 'thou slew the') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 39988', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 39988 after', 1, count(*) FROM troparia WHERE id = 39988 AND length(text) = 272;
-- troparia 39989 [algorithmic-yy2tt] coord-past: and followed
UPDATE troparia SET text = replace(text, 'followed', 'follow')
 WHERE id = 39989 AND length(text) = 329 AND instr(text, 'followed') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 39989', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 39989 after', 1, count(*) FROM troparia WHERE id = 39989 AND length(text) = 327;
-- troparia 39990 [algorithmic-yy2tt] manual: and God delivered and preserved thou didst unharm.
UPDATE troparia SET text = replace(text, 'thou didst unharm.', 'thee unharmed.')
 WHERE id = 39990 AND length(text) = 335 AND instr(text, 'thou didst unharm.') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 39990', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 39990 after', 1, count(*) FROM troparia WHERE id = 39990 AND length(text) = 331;
-- troparia 39995 [algorithmic-yy2tt] coord-past: and followed
UPDATE troparia SET text = replace(text, 'followed', 'follow')
 WHERE id = 39995 AND length(text) = 307 AND instr(text, 'followed') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 39995', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 39995 after', 1, count(*) FROM troparia WHERE id = 39995 AND length(text) = 305;
-- troparia 40002 [algorithmic-yy2tt] coord-past: and received
UPDATE troparia SET text = replace(text, 'received', 'receive')
 WHERE id = 40002 AND length(text) = 286 AND instr(text, 'received') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 40002', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 40002 after', 1, count(*) FROM troparia WHERE id = 40002 AND length(text) = 285;
-- troparia 40009 [algorithmic-yy2tt] coord-past: and followed
UPDATE troparia SET text = replace(text, 'followed', 'follow')
 WHERE id = 40009 AND length(text) = 307 AND instr(text, 'followed') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 40009', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 40009 after', 1, count(*) FROM troparia WHERE id = 40009 AND length(text) = 305;
-- troparia 40010 [algorithmic-yy2tt] past: thou overthrew
UPDATE troparia SET text = replace(text, 'overthrew', 'didst overthrow')
 WHERE id = 40010 AND length(text) = 201 AND instr(text, 'overthrew') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 40010', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 40010 after', 1, count(*) FROM troparia WHERE id = 40010 AND length(text) = 207;
-- troparia 40021 [algorithmic-yy2tt] present: thou drive; who-agree: wipe; coord-present: and end
UPDATE troparia SET text = replace(replace(replace(text, 'who wipe away', 'who wipest away'), 'thou drive away', 'thou drivest away'), 'and end the', 'and endest the')
 WHERE id = 40021 AND length(text) = 274 AND instr(text, 'who wipe away') > 0 AND instr(text, 'thou drive away') > 0 AND instr(text, 'and end the') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 40021', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 40021 after', 1, count(*) FROM troparia WHERE id = 40021 AND length(text) = 281;
-- troparia 40025 [algorithmic-yy2tt] past: thou laid
UPDATE troparia SET text = replace(text, 'thou laid down', 'thou didst lay down')
 WHERE id = 40025 AND length(text) = 370 AND instr(text, 'thou laid down') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 40025', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 40025 after', 1, count(*) FROM troparia WHERE id = 40025 AND length(text) = 375;
-- troparia 40033 [algorithmic-yy2tt] coord-past: and followed
UPDATE troparia SET text = replace(text, 'followed', 'follow')
 WHERE id = 40033 AND length(text) = 326 AND instr(text, 'followed') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 40033', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 40033 after', 1, count(*) FROM troparia WHERE id = 40033 AND length(text) = 324;
-- troparia 40045 [algorithmic-yy2tt] present: thou guide
UPDATE troparia SET text = replace(text, 'thou guide us', 'thou guidest us')
 WHERE id = 40045 AND length(text) = 386 AND instr(text, 'thou guide us') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 40045', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 40045 after', 1, count(*) FROM troparia WHERE id = 40045 AND length(text) = 388;
-- troparia 40060 [algorithmic-yy2tt] present: thou wish
UPDATE troparia SET text = replace(text, 'thou wish.', 'thou wishest.')
 WHERE id = 40060 AND length(text) = 300 AND instr(text, 'thou wish.') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 40060', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 40060 after', 1, count(*) FROM troparia WHERE id = 40060 AND length(text) = 303;
-- troparia 40074 [algorithmic-yy2tt] present: thou dispense
UPDATE troparia SET text = replace(text, 'dispense', 'dispensest')
 WHERE id = 40074 AND length(text) = 313 AND instr(text, 'dispense') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 40074', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 40074 after', 1, count(*) FROM troparia WHERE id = 40074 AND length(text) = 315;
-- troparia 40102 [algorithmic-yy2tt] past-ed: thou drowned
UPDATE troparia SET text = replace(text, 'mightily drowned', 'didst mightily drown')
 WHERE id = 40102 AND length(text) = 244 AND instr(text, 'mightily drowned') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 40102', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 40102 after', 1, count(*) FROM troparia WHERE id = 40102 AND length(text) = 248;
-- troparia 40103 [algorithmic-yy2tt] coord-past: and followed
UPDATE troparia SET text = replace(text, 'followed', 'follow')
 WHERE id = 40103 AND length(text) = 308 AND instr(text, 'followed') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 40103', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 40103 after', 1, count(*) FROM troparia WHERE id = 40103 AND length(text) = 306;
-- troparia 40107 [algorithmic-yy2tt] coord-copula: and became
UPDATE troparia SET text = replace(text, ' became ', ' didst become ')
 WHERE id = 40107 AND length(text) = 313 AND instr(text, ' became ') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 40107', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 40107 after', 1, count(*) FROM troparia WHERE id = 40107 AND length(text) = 319;
-- troparia 40114 [algorithmic-yy2tt] obj-after-have: have thou
UPDATE troparia SET text = replace(text, 'have thou as', 'have thee as')
 WHERE id = 40114 AND length(text) = 358 AND instr(text, 'have thou as') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 40114', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 40114 after', 1, count(*) FROM troparia WHERE id = 40114 AND length(text) = 358;
-- troparia 40123 [algorithmic-yy2tt] past-ed: thou prepared; coord-past: and slew
UPDATE troparia SET text = replace(replace(text, 'bravely prepared', 'didst bravely prepare'), 'and slew Copronymus', 'and slay Copronymus')
 WHERE id = 40123 AND length(text) = 321 AND instr(text, 'bravely prepared') > 0 AND instr(text, 'and slew Copronymus') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 40123', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 40123 after', 1, count(*) FROM troparia WHERE id = 40123 AND length(text) = 326;
-- troparia 40140 [algorithmic-yy2tt] past-ed: thou revealed; coord-past: and hastened
UPDATE troparia SET text = replace(replace(text, 'courageously revealed', 'didst courageously reveal'), 'hastened', 'hasten')
 WHERE id = 40140 AND length(text) = 265 AND instr(text, 'courageously revealed') > 0 AND instr(text, 'hastened') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 40140', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 40140 after', 1, count(*) FROM troparia WHERE id = 40140 AND length(text) = 267;
-- troparia 40144 [algorithmic-yy2tt] stem: \bdidst (\w+ly )?persever\b
UPDATE troparia SET text = replace(text, 'persever', 'persevere')
 WHERE id = 40144 AND length(text) = 261 AND instr(text, 'persever') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 40144', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 40144 after', 1, count(*) FROM troparia WHERE id = 40144 AND length(text) = 262;
-- troparia 40145 [algorithmic-yy2tt] coord-past: and rejected
UPDATE troparia SET text = replace(text, 'rejected', 'reject')
 WHERE id = 40145 AND length(text) = 284 AND instr(text, 'rejected') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 40145', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 40145 after', 1, count(*) FROM troparia WHERE id = 40145 AND length(text) = 282;
-- troparia 40159 [algorithmic-yy2tt] coord-past: and bore
UPDATE troparia SET text = replace(text, 'and bore fruit;', 'and bear fruit;')
 WHERE id = 40159 AND length(text) = 291 AND instr(text, 'and bore fruit;') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 40159', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 40159 after', 1, count(*) FROM troparia WHERE id = 40159 AND length(text) = 291;
-- troparia 40178 [algorithmic-yy2tt] coord-past: and shone
UPDATE troparia SET text = replace(text, 'and shone forth', 'and shine forth')
 WHERE id = 40178 AND length(text) = 181 AND instr(text, 'and shone forth') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 40178', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 40178 after', 1, count(*) FROM troparia WHERE id = 40178 AND length(text) = 181;
-- troparia 40185 [algorithmic-yy2tt] present: thou radiate; coord-past: and came
UPDATE troparia SET text = replace(replace(text, 'and came west,', 'and come west,'), ' radiate ', ' radiatest ')
 WHERE id = 40185 AND length(text) = 341 AND instr(text, 'and came west,') > 0 AND instr(text, ' radiate ') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 40185', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 40185 after', 1, count(*) FROM troparia WHERE id = 40185 AND length(text) = 343;
-- troparia 40191 [algorithmic-yy2tt] coord-past: and went
UPDATE troparia SET text = replace(text, 'and went to', 'and go to')
 WHERE id = 40191 AND length(text) = 490 AND instr(text, 'and went to') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 40191', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 40191 after', 1, count(*) FROM troparia WHERE id = 40191 AND length(text) = 488;
-- troparia 40209 [algorithmic-yy2tt] object: found thou; coord-past: and gave
UPDATE troparia SET text = replace(replace(text, 'found thou to', 'found thee to'), 'and gave courage', 'and give courage')
 WHERE id = 40209 AND length(text) = 326 AND instr(text, 'found thou to') > 0 AND instr(text, 'and gave courage') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 40209', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 40209 after', 1, count(*) FROM troparia WHERE id = 40209 AND length(text) = 326;
-- troparia 40213 [algorithmic-yy2tt] coord-past: and followed
UPDATE troparia SET text = replace(text, 'followed', 'follow')
 WHERE id = 40213 AND length(text) = 305 AND instr(text, 'followed') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 40213', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 40213 after', 1, count(*) FROM troparia WHERE id = 40213 AND length(text) = 303;
-- troparia 40219 [algorithmic-yy2tt] coord-copula: and contended
UPDATE troparia SET text = replace(text, 'contended', 'didst contend')
 WHERE id = 40219 AND length(text) = 272 AND instr(text, 'contended') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 40219', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 40219 after', 1, count(*) FROM troparia WHERE id = 40219 AND length(text) = 276;
-- troparia 40247 [algorithmic-yy2tt] coord-past: and followed
UPDATE troparia SET text = replace(text, 'followed', 'follow')
 WHERE id = 40247 AND length(text) = 306 AND instr(text, 'followed') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 40247', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 40247 after', 1, count(*) FROM troparia WHERE id = 40247 AND length(text) = 304;
-- troparia 40250 [algorithmic-yy2tt] coord-past: and flourished
UPDATE troparia SET text = replace(text, 'flourished.', 'flourish.')
 WHERE id = 40250 AND length(text) = 305 AND instr(text, 'flourished.') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 40250', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 40250 after', 1, count(*) FROM troparia WHERE id = 40250 AND length(text) = 303;
-- troparia 40252 [algorithmic-yy2tt] coord-past: and flourished
UPDATE troparia SET text = replace(text, 'flourished', 'flourish')
 WHERE id = 40252 AND length(text) = 160 AND instr(text, 'flourished') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 40252', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 40252 after', 1, count(*) FROM troparia WHERE id = 40252 AND length(text) = 158;
-- troparia 40265 [algorithmic-yy2tt] present: thou wish
UPDATE troparia SET text = replace(text, 'thou wish, thou', 'thou wishest, thou')
 WHERE id = 40265 AND length(text) = 302 AND instr(text, 'thou wish, thou') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 40265', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 40265 after', 1, count(*) FROM troparia WHERE id = 40265 AND length(text) = 305;
-- troparia 40278 [algorithmic-yy2tt] coord-past: and followed
UPDATE troparia SET text = replace(text, 'followed', 'follow')
 WHERE id = 40278 AND length(text) = 325 AND instr(text, 'followed') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 40278', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 40278 after', 1, count(*) FROM troparia WHERE id = 40278 AND length(text) = 323;
-- troparia 40285 [algorithmic-yy2tt] present: thou intercede
UPDATE troparia SET text = replace(text, 'intercede', 'intercedest')
 WHERE id = 40285 AND length(text) = 298 AND instr(text, 'intercede') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 40285', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 40285 after', 1, count(*) FROM troparia WHERE id = 40285 AND length(text) = 300;
-- troparia 40288 [algorithmic-yy2tt] coord-past: and kept
UPDATE troparia SET text = replace(text, 'and kept the', 'and keep the')
 WHERE id = 40288 AND length(text) = 261 AND instr(text, 'and kept the') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 40288', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 40288 after', 1, count(*) FROM troparia WHERE id = 40288 AND length(text) = 261;
-- troparia 40293 [algorithmic-yy2tt] present: thou protect
UPDATE troparia SET text = replace(text, ' protect ', ' protectest ')
 WHERE id = 40293 AND length(text) = 321 AND instr(text, ' protect ') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 40293', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 40293 after', 1, count(*) FROM troparia WHERE id = 40293 AND length(text) = 324;
-- troparia 40326 [algorithmic-yy2tt] past: thou laid
UPDATE troparia SET text = replace(text, 'thou laid down', 'thou didst lay down')
 WHERE id = 40326 AND length(text) = 287 AND instr(text, 'thou laid down') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 40326', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 40326 after', 1, count(*) FROM troparia WHERE id = 40326 AND length(text) = 292;
-- troparia 40329 [algorithmic-yy2tt] coord-past: and instituted
UPDATE troparia SET text = replace(text, 'instituted', 'institute')
 WHERE id = 40329 AND length(text) = 358 AND instr(text, 'instituted') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 40329', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 40329 after', 1, count(*) FROM troparia WHERE id = 40329 AND length(text) = 357;
-- troparia 40333 [algorithmic-yy2tt] coord-past: and followed
UPDATE troparia SET text = replace(text, 'followed', 'follow')
 WHERE id = 40333 AND length(text) = 325 AND instr(text, 'followed') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 40333', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 40333 after', 1, count(*) FROM troparia WHERE id = 40333 AND length(text) = 323;
-- troparia 40336 [algorithmic-yy2tt] object: ask Thou
UPDATE troparia SET text = replace(text, 'ask Thou, our', 'ask Thee, our')
 WHERE id = 40336 AND length(text) = 293 AND instr(text, 'ask Thou, our') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 40336', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 40336 after', 1, count(*) FROM troparia WHERE id = 40336 AND length(text) = 293;
-- troparia 40349 [algorithmic-yy2tt] obj-after-have: have thou
UPDATE troparia SET text = replace(text, 'have thou as', 'have thee as')
 WHERE id = 40349 AND length(text) = 296 AND instr(text, 'have thou as') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 40349', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 40349 after', 1, count(*) FROM troparia WHERE id = 40349 AND length(text) = 296;
-- troparia 40364 [algorithmic-yy2tt] present: thou sing; present: Thou pray; past-ed: thou gathered; stem: \bdidst (\w+ly )?passe\b
UPDATE troparia SET text = replace(replace(replace(replace(text, 'didst passe through', 'didst pass through'), 'thou sing hymns', 'thou singest hymns'), 'ever pray that', 'ever prayest that'), 'painstakingly gathered!', 'didst painstakingly gather!')
 WHERE id = 40364 AND length(text) = 282 AND instr(text, 'didst passe through') > 0 AND instr(text, 'thou sing hymns') > 0 AND instr(text, 'ever pray that') > 0 AND instr(text, 'painstakingly gathered!') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 40364', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 40364 after', 1, count(*) FROM troparia WHERE id = 40364 AND length(text) = 291;
-- troparia 40365 [algorithmic-yy2tt] coord-past: and followed
UPDATE troparia SET text = replace(text, 'followed', 'follow')
 WHERE id = 40365 AND length(text) = 313 AND instr(text, 'followed') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 40365', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 40365 after', 1, count(*) FROM troparia WHERE id = 40365 AND length(text) = 311;
-- troparia 40375 [algorithmic-yy2tt] stem: \bdidst (\w+ly )?confesse\b
UPDATE troparia SET text = replace(text, 'confesse', 'confess')
 WHERE id = 40375 AND length(text) = 433 AND instr(text, 'confesse') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 40375', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 40375 after', 1, count(*) FROM troparia WHERE id = 40375 AND length(text) = 432;
-- troparia 40379 [algorithmic-yy2tt] coord-past: and received
UPDATE troparia SET text = replace(text, 'received', 'receive')
 WHERE id = 40379 AND length(text) = 316 AND instr(text, 'received') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 40379', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 40379 after', 1, count(*) FROM troparia WHERE id = 40379 AND length(text) = 315;
-- troparia 40388 [algorithmic-yy2tt] present: thou dispense
UPDATE troparia SET text = replace(text, 'dispense', 'dispensest')
 WHERE id = 40388 AND length(text) = 313 AND instr(text, 'dispense') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 40388', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 40388 after', 1, count(*) FROM troparia WHERE id = 40388 AND length(text) = 315;
-- troparia 40393 [algorithmic-yy2tt] stem: \bdidst (\w+ly )?possesse\b
UPDATE troparia SET text = replace(text, 'possesse', 'possess')
 WHERE id = 40393 AND length(text) = 196 AND instr(text, 'possesse') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 40393', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 40393 after', 1, count(*) FROM troparia WHERE id = 40393 AND length(text) = 195;
-- troparia 40397 [algorithmic-yy2tt] coord-past: and provided; stem: \bdidst (\w+ly )?persever\b
UPDATE troparia SET text = replace(replace(text, 'persever', 'persevere'), 'provided', 'provide')
 WHERE id = 40397 AND length(text) = 245 AND instr(text, 'persever') > 0 AND instr(text, 'provided') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 40397', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 40397 after', 1, count(*) FROM troparia WHERE id = 40397 AND length(text) = 245;
-- troparia 40405 [algorithmic-yy2tt] coord-past: and followed
UPDATE troparia SET text = replace(text, 'followed', 'follow')
 WHERE id = 40405 AND length(text) = 308 AND instr(text, 'followed') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 40405', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 40405 after', 1, count(*) FROM troparia WHERE id = 40405 AND length(text) = 306;
-- troparia 40406 [algorithmic-yy2tt] present: thou teach
UPDATE troparia SET text = replace(text, 'thou teach all', 'thou teachest all')
 WHERE id = 40406 AND length(text) = 308 AND instr(text, 'thou teach all') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 40406', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 40406 after', 1, count(*) FROM troparia WHERE id = 40406 AND length(text) = 311;
-- troparia 40409 [algorithmic-yy2tt] obj-after-have: have thou
UPDATE troparia SET text = replace(text, 'have thou as', 'have thee as')
 WHERE id = 40409 AND length(text) = 358 AND instr(text, 'have thou as') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 40409', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 40409 after', 1, count(*) FROM troparia WHERE id = 40409 AND length(text) = 358;
-- troparia 40426 [algorithmic-yy2tt] present: thou guide
UPDATE troparia SET text = replace(text, 'thou guide us', 'thou guidest us')
 WHERE id = 40426 AND length(text) = 317 AND instr(text, 'thou guide us') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 40426', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 40426 after', 1, count(*) FROM troparia WHERE id = 40426 AND length(text) = 319;
-- troparia 40429 [algorithmic-yy2tt] object: Summoning thou; oca: 2024-11-16.docx
UPDATE troparia SET text = 'With zeal didst thou follow Christ the Master,
Who, in His goodness, appeared on earth to mankind.
Summoning thee from the customs house,
He revealed thee as a chosen apostle:
the proclaimer of the Gospel to the whole world.
Therefore, divinely eloquent Matthew,
we honor thy precious memory.
Entreat the merciful God that He may grant our souls remission of transgressions!', source = 'oca-menaion'
 WHERE id = 40429 AND text = 'With zeal, thou didst follow Christ the Master,
who in His goodness, appeared on earth to mankind.
Summoning thou from the custom house,
He revealed thee as a chosen apostle:
the proclaimer of the Gospel to the whole world!
Therefore, divinely eloquent Matthew,
we honor thy precious memory!
Entreat merciful God that He may grant our souls remission of transgressions.';
INSERT INTO _guard_tt_grammar VALUES ('troparia 40429', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 40429 after', 1, count(*) FROM troparia WHERE id = 40429 AND length(text) = 374;
-- troparia 40435 [algorithmic-yy2tt] object: entitle thou
UPDATE troparia SET text = replace(text, 'entitle thou to', 'entitle thee to')
 WHERE id = 40435 AND length(text) = 203 AND instr(text, 'entitle thou to') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 40435', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 40435 after', 1, count(*) FROM troparia WHERE id = 40435 AND length(text) = 203;
-- troparia 40439 [algorithmic-yy2tt] coord-copula: and lived
UPDATE troparia SET text = replace(text, 'and lived together', 'and didst live together')
 WHERE id = 40439 AND length(text) = 263 AND instr(text, 'and lived together') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 40439', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 40439 after', 1, count(*) FROM troparia WHERE id = 40439 AND length(text) = 268;
-- troparia 40451 [algorithmic-yy2tt] present: thou drive; who-agree: wipe; coord-present: and destroy
UPDATE troparia SET text = replace(replace(replace(text, 'who wipe away', 'who wipest away'), 'thou drive away', 'thou drivest away'), ' destroy ', ' destroyest ')
 WHERE id = 40451 AND length(text) = 272 AND instr(text, 'who wipe away') > 0 AND instr(text, 'thou drive away') > 0 AND instr(text, ' destroy ') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 40451', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 40451 after', 1, count(*) FROM troparia WHERE id = 40451 AND length(text) = 279;
-- troparia 40453 [algorithmic-yy2tt] coord-past: and followed
UPDATE troparia SET text = replace(text, 'followed', 'follow')
 WHERE id = 40453 AND length(text) = 305 AND instr(text, 'followed') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 40453', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 40453 after', 1, count(*) FROM troparia WHERE id = 40453 AND length(text) = 303;
-- troparia 40455 [algorithmic-yy2tt] coord-past: and endured
UPDATE troparia SET text = replace(text, ' endured ', ' endure ')
 WHERE id = 40455 AND length(text) = 257 AND instr(text, ' endured ') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 40455', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 40455 after', 1, count(*) FROM troparia WHERE id = 40455 AND length(text) = 256;
-- troparia 40456 [algorithmic-yy2tt] coord-past: and glorified
UPDATE troparia SET text = replace(text, 'glorified', 'glorify')
 WHERE id = 40456 AND length(text) = 263 AND instr(text, 'glorified') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 40456', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 40456 after', 1, count(*) FROM troparia WHERE id = 40456 AND length(text) = 261;
-- troparia 40477 [algorithmic-yy2tt] coord-past: and settled
UPDATE troparia SET text = replace(text, ' settled ', ' settle ')
 WHERE id = 40477 AND length(text) = 556 AND instr(text, ' settled ') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 40477', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 40477 after', 1, count(*) FROM troparia WHERE id = 40477 AND length(text) = 555;
-- troparia 40478 [algorithmic-yy2tt] object: knows thou
UPDATE troparia SET text = replace(text, 'knows thou to', 'knows thee to')
 WHERE id = 40478 AND length(text) = 258 AND instr(text, 'knows thou to') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 40478', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 40478 after', 1, count(*) FROM troparia WHERE id = 40478 AND length(text) = 258;
-- troparia 40489 [algorithmic-yy2tt] past: Thou laid; coord-past: and received
UPDATE troparia SET text = replace(replace(text, 'Thou laid down', 'Thou didst lay down'), 'received', 'receive')
 WHERE id = 40489 AND length(text) = 308 AND instr(text, 'Thou laid down') > 0 AND instr(text, 'received') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 40489', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 40489 after', 1, count(*) FROM troparia WHERE id = 40489 AND length(text) = 312;
-- troparia 40499 [algorithmic-yy2tt] coord-past: and became; manual: those who praise thee mayest be
UPDATE troparia SET text = replace(replace(text, ' became ', ' become '), ' mayest ', ' may ')
 WHERE id = 40499 AND length(text) = 373 AND instr(text, ' became ') > 0 AND instr(text, ' mayest ') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 40499', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 40499 after', 1, count(*) FROM troparia WHERE id = 40499 AND length(text) = 370;
-- troparia 40513 [algorithmic-yy2tt] object: knows thou
UPDATE troparia SET text = replace(text, 'knows thou as', 'knows thee as')
 WHERE id = 40513 AND length(text) = 274 AND instr(text, 'knows thou as') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 40513', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 40513 after', 1, count(*) FROM troparia WHERE id = 40513 AND length(text) = 274;
-- troparia 40535 [algorithmic-yy2tt] present: thou shine
UPDATE troparia SET text = replace(text, 'thou shine forth', 'thou shinest forth')
 WHERE id = 40535 AND length(text) = 328 AND instr(text, 'thou shine forth') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 40535', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 40535 after', 1, count(*) FROM troparia WHERE id = 40535 AND length(text) = 330;
-- troparia 40555 [algorithmic-yy2tt] coord-past: and came
UPDATE troparia SET text = replace(text, 'and came to', 'and come to')
 WHERE id = 40555 AND length(text) = 337 AND instr(text, 'and came to') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 40555', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 40555 after', 1, count(*) FROM troparia WHERE id = 40555 AND length(text) = 337;
-- troparia 40561 [algorithmic-yy2tt] coord-past: and settled
UPDATE troparia SET text = replace(text, ' settled ', ' settle ')
 WHERE id = 40561 AND length(text) = 556 AND instr(text, ' settled ') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 40561', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 40561 after', 1, count(*) FROM troparia WHERE id = 40561 AND length(text) = 555;
-- troparia 40563 [algorithmic-yy2tt] object: revere thou
UPDATE troparia SET text = replace(text, 'revere thou.
Glory', 'revere thee.
Glory')
 WHERE id = 40563 AND length(text) = 363 AND instr(text, 'revere thou.
Glory') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 40563', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 40563 after', 1, count(*) FROM troparia WHERE id = 40563 AND length(text) = 363;
-- troparia 40573 [algorithmic-yy2tt] past-ed: thou prepared; coord-past: and slew
UPDATE troparia SET text = replace(replace(text, 'bravely prepared', 'didst bravely prepare'), 'and slew Copronymus', 'and slay Copronymus')
 WHERE id = 40573 AND length(text) = 322 AND instr(text, 'bravely prepared') > 0 AND instr(text, 'and slew Copronymus') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 40573', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 40573 after', 1, count(*) FROM troparia WHERE id = 40573 AND length(text) = 327;
-- troparia 40589 [algorithmic-yy2tt] coord-past: and followed
UPDATE troparia SET text = replace(text, 'followed', 'follow')
 WHERE id = 40589 AND length(text) = 316 AND instr(text, 'followed') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 40589', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 40589 after', 1, count(*) FROM troparia WHERE id = 40589 AND length(text) = 314;
-- troparia 40603 [algorithmic-yy2tt] present: thou gladden; coord-past: and distributed; stem: \bdidst (\w+ly )?possesse\b
UPDATE troparia SET text = replace(replace(replace(text, 'possesse', 'possess'), 'distributed', 'distribute'), ' gladden ', ' gladdenest ')
 WHERE id = 40603 AND length(text) = 250 AND instr(text, 'possesse') > 0 AND instr(text, 'distributed') > 0 AND instr(text, ' gladden ') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 40603', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 40603 after', 1, count(*) FROM troparia WHERE id = 40603 AND length(text) = 251;
-- troparia 40616 [algorithmic-yy2tt] coord-present: and drive
UPDATE troparia SET text = replace(text, 'and drive away', 'and drivest away')
 WHERE id = 40616 AND length(text) = 431 AND instr(text, 'and drive away') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 40616', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 40616 after', 1, count(*) FROM troparia WHERE id = 40616 AND length(text) = 433;
-- troparia 40617 [algorithmic-yy2tt] coord-past: and showed
UPDATE troparia SET text = replace(text, ' showed ', ' show ')
 WHERE id = 40617 AND length(text) = 342 AND instr(text, ' showed ') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 40617', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 40617 after', 1, count(*) FROM troparia WHERE id = 40617 AND length(text) = 340;
-- troparia 40620 [algorithmic-yy2tt] coord-past: and followed
UPDATE troparia SET text = replace(text, 'followed', 'follow')
 WHERE id = 40620 AND length(text) = 305 AND instr(text, 'followed') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 40620', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 40620 after', 1, count(*) FROM troparia WHERE id = 40620 AND length(text) = 303;
-- troparia 40628 [algorithmic-yy2tt] coord-past: and became
UPDATE troparia SET text = replace(text, ' became ', ' become ')
 WHERE id = 40628 AND length(text) = 242 AND instr(text, ' became ') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 40628', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 40628 after', 1, count(*) FROM troparia WHERE id = 40628 AND length(text) = 242;
-- troparia 40630 [algorithmic-yy2tt] coord-past: and took
UPDATE troparia SET text = replace(text, 'joyfully took the', 'joyfully take the')
 WHERE id = 40630 AND length(text) = 255 AND instr(text, 'joyfully took the') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 40630', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 40630 after', 1, count(*) FROM troparia WHERE id = 40630 AND length(text) = 255;
-- troparia 40631 [algorithmic-yy2tt] past: thou laid
UPDATE troparia SET text = replace(text, 'thou laid down', 'thou didst lay down')
 WHERE id = 40631 AND length(text) = 253 AND instr(text, 'thou laid down') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 40631', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 40631 after', 1, count(*) FROM troparia WHERE id = 40631 AND length(text) = 258;
-- troparia 40633 [algorithmic-yy2tt] stem: \bdidst (\w+ly )?confesse\b
UPDATE troparia SET text = replace(text, 'confesse', 'confess')
 WHERE id = 40633 AND length(text) = 378 AND instr(text, 'confesse') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 40633', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 40633 after', 1, count(*) FROM troparia WHERE id = 40633 AND length(text) = 377;
-- troparia 40671 [algorithmic-yy2tt] coord-past: and settled
UPDATE troparia SET text = replace(text, ' settled ', ' settle ')
 WHERE id = 40671 AND length(text) = 464 AND instr(text, ' settled ') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 40671', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 40671 after', 1, count(*) FROM troparia WHERE id = 40671 AND length(text) = 463;
-- troparia 40672 [algorithmic-yy2tt] object: revere thou
UPDATE troparia SET text = replace(text, 'revere thou with', 'revere thee with')
 WHERE id = 40672 AND length(text) = 514 AND instr(text, 'revere thou with') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 40672', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 40672 after', 1, count(*) FROM troparia WHERE id = 40672 AND length(text) = 514;
-- troparia 40679 [algorithmic-yy2tt] vocative: thou, our Father Anthimus, have
UPDATE troparia SET text = replace(text, 'Anthimus, have slain', 'Anthimus, hast slain')
 WHERE id = 40679 AND length(text) = 246 AND instr(text, 'Anthimus, have slain') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 40679', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 40679 after', 1, count(*) FROM troparia WHERE id = 40679 AND length(text) = 246;
-- troparia 40687 [algorithmic-yy2tt] object: making thou
UPDATE troparia SET text = replace(text, 'making thou a', 'making thee a')
 WHERE id = 40687 AND length(text) = 210 AND instr(text, 'making thou a') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 40687', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 40687 after', 1, count(*) FROM troparia WHERE id = 40687 AND length(text) = 210;
-- troparia 40690 [algorithmic-yy2tt] coord-past: and followed
UPDATE troparia SET text = replace(text, 'followed', 'follow')
 WHERE id = 40690 AND length(text) = 329 AND instr(text, 'followed') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 40690', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 40690 after', 1, count(*) FROM troparia WHERE id = 40690 AND length(text) = 327;
-- troparia 40692 [algorithmic-yy2tt] present: thou gush
UPDATE troparia SET text = replace(text, 'thou gush forth', 'thou gushest forth')
 WHERE id = 40692 AND length(text) = 359 AND instr(text, 'thou gush forth') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 40692', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 40692 after', 1, count(*) FROM troparia WHERE id = 40692 AND length(text) = 362;
-- troparia 40694 [algorithmic-yy2tt] object: ask thou
UPDATE troparia SET text = replace(text, 'ask thou to', 'ask thee to')
 WHERE id = 40694 AND length(text) = 306 AND instr(text, 'ask thou to') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 40694', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 40694 after', 1, count(*) FROM troparia WHERE id = 40694 AND length(text) = 306;
-- troparia 40699 [algorithmic-yy2tt] object: pray thou
UPDATE troparia SET text = replace(text, 'pray thou, Father', 'pray thee, Father')
 WHERE id = 40699 AND length(text) = 279 AND instr(text, 'pray thou, Father') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 40699', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 40699 after', 1, count(*) FROM troparia WHERE id = 40699 AND length(text) = 279;
-- troparia 40710 [algorithmic-yy2tt] coord-past: and transformed
UPDATE troparia SET text = replace(text, 'transformed', 'transform')
 WHERE id = 40710 AND length(text) = 403 AND instr(text, 'transformed') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 40710', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 40710 after', 1, count(*) FROM troparia WHERE id = 40710 AND length(text) = 401;
-- troparia 40712 [algorithmic-yy2tt] coord-past: and showed
UPDATE troparia SET text = replace(text, ' showed ', ' show ')
 WHERE id = 40712 AND length(text) = 336 AND instr(text, ' showed ') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 40712', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 40712 after', 1, count(*) FROM troparia WHERE id = 40712 AND length(text) = 334;
-- troparia 40715 [algorithmic-yy2tt] past-ed: thou endured
UPDATE troparia SET text = replace(text, 'willingly endured', 'didst willingly endure')
 WHERE id = 40715 AND length(text) = 374 AND instr(text, 'willingly endured') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 40715', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 40715 after', 1, count(*) FROM troparia WHERE id = 40715 AND length(text) = 379;
-- troparia 40723 [algorithmic-yy2tt] stem: \bdidst (\w+ly )?aspir\b
UPDATE troparia SET text = replace(text, 'didst aspir to', 'didst aspire to')
 WHERE id = 40723 AND length(text) = 282 AND instr(text, 'didst aspir to') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 40723', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 40723 after', 1, count(*) FROM troparia WHERE id = 40723 AND length(text) = 283;
-- troparia 40724 [algorithmic-yy2tt] stem: \bdidst (\w+ly )?possesse\b
UPDATE troparia SET text = replace(text, 'possesse', 'possess')
 WHERE id = 40724 AND length(text) = 171 AND instr(text, 'possesse') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 40724', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 40724 after', 1, count(*) FROM troparia WHERE id = 40724 AND length(text) = 170;
-- troparia 40735 [algorithmic-yy2tt] stem: \bdidst (\w+ly )?confesse\b
UPDATE troparia SET text = replace(text, 'confesse', 'confess')
 WHERE id = 40735 AND length(text) = 294 AND instr(text, 'confesse') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 40735', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 40735 after', 1, count(*) FROM troparia WHERE id = 40735 AND length(text) = 293;
-- troparia 40742 [algorithmic-yy2tt] coord-past: and stood
UPDATE troparia SET text = replace(text, 'and stood firm', 'and stand firm')
 WHERE id = 40742 AND length(text) = 391 AND instr(text, 'and stood firm') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 40742', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 40742 after', 1, count(*) FROM troparia WHERE id = 40742 AND length(text) = 391;
-- troparia 40744 [algorithmic-yy2tt] past-ed: thou desired
UPDATE troparia SET text = replace(text, 'bravely desired', 'didst bravely desire')
 WHERE id = 40744 AND length(text) = 315 AND instr(text, 'bravely desired') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 40744', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 40744 after', 1, count(*) FROM troparia WHERE id = 40744 AND length(text) = 320;
-- troparia 40745 [algorithmic-yy2tt] coord-aux: and are
UPDATE troparia SET text = replace(text, 'and are a', 'and art a')
 WHERE id = 40745 AND length(text) = 205 AND instr(text, 'and are a') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 40745', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 40745 after', 1, count(*) FROM troparia WHERE id = 40745 AND length(text) = 205;
-- troparia 40746 [algorithmic-yy2tt] past-ed: thou followed; coord-aux: and were
UPDATE troparia SET text = replace(replace(text, 'steadfastly followed', 'didst steadfastly follow'), 'and were a', 'and wast a')
 WHERE id = 40746 AND length(text) = 449 AND instr(text, 'steadfastly followed') > 0 AND instr(text, 'and were a') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 40746', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 40746 after', 1, count(*) FROM troparia WHERE id = 40746 AND length(text) = 453;
-- troparia 40747 [algorithmic-yy2tt] object: regarding thou
UPDATE troparia SET text = replace(text, 'regarding thou as', 'regarding thee as')
 WHERE id = 40747 AND length(text) = 669 AND instr(text, 'regarding thou as') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 40747', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 40747 after', 1, count(*) FROM troparia WHERE id = 40747 AND length(text) = 669;
-- troparia 40767 [algorithmic-yy2tt] present: thou gladden
UPDATE troparia SET text = replace(text, ' gladden ', ' gladdenest ')
 WHERE id = 40767 AND length(text) = 341 AND instr(text, ' gladden ') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 40767', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 40767 after', 1, count(*) FROM troparia WHERE id = 40767 AND length(text) = 344;
-- troparia 40789 [algorithmic-yy2tt] present: thou protect
UPDATE troparia SET text = replace(text, ' protect ', ' protectest ')
 WHERE id = 40789 AND length(text) = 297 AND instr(text, ' protect ') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 40789', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 40789 after', 1, count(*) FROM troparia WHERE id = 40789 AND length(text) = 300;
-- troparia 40790 [algorithmic-yy2tt] obj-after-have: have thou
UPDATE troparia SET text = replace(text, 'have thou as', 'have thee as')
 WHERE id = 40790 AND length(text) = 376 AND instr(text, 'have thou as') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 40790', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 40790 after', 1, count(*) FROM troparia WHERE id = 40790 AND length(text) = 376;
-- troparia 40808 [algorithmic-yy2tt] object: adorning thou; oca: 2024-12-21.docx
UPDATE troparia SET text = 'Thou wast a beautiful virgin, wise Juliana,
and as thy soul was wounded with divine love,
thy body was also pierced with the wounds of martyrdom adorning thee as a bride of Christ and His martyr.
Now as thou dwellest in the heavenly bridal chamber,
thou dost pray for us all.', source = 'oca-menaion'
 WHERE id = 40808 AND text = 'Thou wast a beautiful virgin, wise Juliana,
and as thy soul was wounded with divine love,
thy body was also pierced with the wounds of martyrdom adorning thou as a bride of Christ and His martyr.
Now as thou dwellest in the heavenly bridal chamber,
thou prayest for us all.';
INSERT INTO _guard_tt_grammar VALUES ('troparia 40808', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 40808 after', 1, count(*) FROM troparia WHERE id = 40808 AND length(text) = 275;
-- troparia 40812 [algorithmic-yy2tt] present: thou pour
UPDATE troparia SET text = replace(text, 'ever pour forth', 'ever pourest forth')
 WHERE id = 40812 AND length(text) = 187 AND instr(text, 'ever pour forth') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 40812', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 40812 after', 1, count(*) FROM troparia WHERE id = 40812 AND length(text) = 190;
-- troparia 40818 [algorithmic-yy2tt] object: revering thou; coord-aux: and have
UPDATE troparia SET text = replace(replace(text, 'and have kept', 'and hast kept'), 'revering thou from', 'revering thee from')
 WHERE id = 40818 AND length(text) = 435 AND instr(text, 'and have kept') > 0 AND instr(text, 'revering thou from') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 40818', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 40818 after', 1, count(*) FROM troparia WHERE id = 40818 AND length(text) = 435;
-- troparia 40820 [algorithmic-yy2tt] coord-past: and led
UPDATE troparia SET text = replace(text, 'and led countless', 'and lead countless')
 WHERE id = 40820 AND length(text) = 251 AND instr(text, 'and led countless') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 40820', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 40820 after', 1, count(*) FROM troparia WHERE id = 40820 AND length(text) = 252;
-- troparia 40837 [algorithmic-yy2tt] who-agree: are
UPDATE troparia SET text = replace(text, 'who are full', 'who art full')
 WHERE id = 40837 AND length(text) = 381 AND instr(text, 'who are full') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 40837', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 40837 after', 1, count(*) FROM troparia WHERE id = 40837 AND length(text) = 381;
-- troparia 40884 [algorithmic-yy2tt] coord-past: and followed
UPDATE troparia SET text = replace(text, 'followed', 'follow')
 WHERE id = 40884 AND length(text) = 305 AND instr(text, 'followed') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 40884', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 40884 after', 1, count(*) FROM troparia WHERE id = 40884 AND length(text) = 303;
-- troparia 40897 [algorithmic-yy2tt] coord-past: and entered; coord-past: and went
UPDATE troparia SET text = replace(replace(text, ' entered ', ' enter '), 'then went to', 'then go to')
 WHERE id = 40897 AND length(text) = 391 AND instr(text, ' entered ') > 0 AND instr(text, 'then went to') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 40897', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 40897 after', 1, count(*) FROM troparia WHERE id = 40897 AND length(text) = 387;
-- troparia 40900 [algorithmic-yy2tt] coord-past: and followed
UPDATE troparia SET text = replace(text, 'followed', 'follow')
 WHERE id = 40900 AND length(text) = 313 AND instr(text, 'followed') > 0;
INSERT INTO _guard_tt_grammar VALUES ('troparia 40900', 1, changes());
INSERT INTO _guard_tt_grammar SELECT 'troparia 40900 after', 1, count(*) FROM troparia WHERE id = 40900 AND length(text) = 311;

DROP TABLE _guard_tt_grammar;
COMMIT;
