# Packet review — 2026-12-31 blast

Services: Great Vespers 01-02 (content 01-03), Divine Liturgy 01-03, Great Compline + Matins 01-05, Festal Liturgy 01-06,
Great Blessing of Waters 01-06. Renders compared: base + `?translation=st-john-damascus-tyler`, 2027-01-01.
Oracles: `reference/orders/2027-0103-order-services.txt`; the OCA texts already held for 01-05 and 01-06.
Every page read visually; the scans stay out of git. The 01-02 Akathist (9 AM) has no sheet and was not reviewed.
`Applied` means on the session's branch. Nothing is live until it is merged to staging and promoted.

## Our defects (all parishes) — applied

| # | Service | Piece | Was | Now |
|---|---|---|---|---|
| D1 | GV 01-02 | Lord I Call | the Prophet with St Gordius; no Forefeast | 3 Forefeast T6, 3 Malachi T8 |
| D2 | GV 01-02 | Lord I Call Glory | "O wise martyr" under the Prophet's name | Forefeast T4 "Oh, the marvelous wonder!" |
| D3 | GV 01-02 | Aposticha Glory/Now | Octoechos Theotokion | Forefeast T5 "Christ our God is coming" |
| D4 | DL 01-03 | Kontakia | none of the Prophet | Resurrection, [Church], Glory Malachi T4, Now Forefeast |
| D5 | DL 01-03 | Prokeimenon / Alleluia | unlabelled / T6 | of the Sunday before Theophany, T6 / T8 |
| D6 | Matins 01-06 | Sessional hymns | Kathisma 1's Glory/Now printed after Kathisma 2; Kathisma 2's two dropped | two after each Kathisma |
| D7 | DL 01-06 | Troparion, Kontakion, Third Antiphon refrain | a second translation ("bare witness", "hath shone upon us") | the OCA text Vespers and Matins already use |

D5: the order gives the tone; the two Alleluia verses are Ps 66:1–2 in the words of our own Theophany Matins. The OCA Liturgy text
for the day was not reachable, so the wording is **unconfirmed**.

## Tyler parish practice (follows the sheets) — applied

| # | Service | Piece |
|---|---|---|
| P1 | GV, DL | Forefeast troparion in the "yourself" wording; Malachi kontakion and Prokeimenon in the sheets' wording |
| P2 | Compline | Litya: two stichera, then "Christ is baptized" at Glory/Now (pen "GNE"). Aposticha: the sheet's translation |
| P3 | Matins | Glory/Now and a last magnification; post-Gospel sticheron; irmoi of Odes 1, 3, 4, 7, 9; Ode 9 irmos again after the verses; exapostilarion T2, once |
| P4 | Matins | Praises: sung opening, six stichera, Glory T6, Now T2 |
| P5 | DL 01-06 | Three antiphons, entrance verse, Prokeimenon, hymn to the Theotokos; last troparion alone |
| P6 | DL 01-06 | Five T2 stichera during communion (sheet names no translator; slips corrected, listed in the file) |
| P7 | 01-06 | Blessing of Waters after the prayer before the ambo, ending in the order of the pen marks. The text is our OCA text, not the sheets' (pp.3–6 say "Do Not Redistribute") |

## For Connie

1. DL 01-03 p.11 is a Jan 2 Vespers "Lord, I have cried" sheet (Tone 4 of the prefeast). Misfiled?
2. GV 01-02 p.4 is headed "30th Sunday"; 01-03 is the 31st.
3. Matins exapostilarion: once, or three times? (1x is written over 3x. We print it once.)
4. Blessing of Waters p.9: does the T6 sticheron "Let us the faithful" go after the kontakion? (Arrow with a "?". We print it after.)
5. Festal Liturgy p.14: Alleluia "Tone 4" on a general strip; the feast's is T1. Which? (We print T1.)
6. Festal Liturgy p.9: is the house-of-Aaron verse out, leaving three troparia? (We print three.)
7. Spelling: "shown forth" for "shone forth" (kontakion); "Seeing the sun" for "the Son" (Compline Aposticha; we keep "sun").
8. Communion stichera: who translated them? "Who art the foundation": perhaps "fountain"?
9. Blessing of Waters: how often is each sticheron sung? (We print 3, 2, 2.) The Prokeimenon verse: "stronghold" or "defender"?

## Seen, not changed

- Compline "God is with us": the sheet's setting differs, as it did at the Nativity.
- Matins 01-06: no Gospel dialogue; no tone on "Let everything that breathes"; "(Repeat…)", "(Heirmos 2…)", "(Oikos ending:)" printed
  as if sung; Magnification verse cited Ps 66:1, sheet 66:2; no Many Years.
- Theophany Liturgy entrance verse, base: an unsourced "O Son of God, baptized…" ending. No OCA text held to settle it.
- Theophany Liturgy dismissal names the day's saints as well as the feast.
- Blessing of Waters: litany and prayers are in no source we hold; a rubric stands in their place. We have one Alleluia verse, the sheet two.
- Raphaela music layer not rebuilt here (stichera rows moved): `scripts/db-merge.sh` does it in the services lane.
- `corrections_log` not stamped (services lane only).
