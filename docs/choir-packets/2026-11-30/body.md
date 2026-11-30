# Choir blast — 2026-11-30

**Subject:** St John Choir Email Blast 11/30

## Email text

From: Connie Russell <cjruss63@gmail.com>
Date: 2026-11-30 (Mon)
Subject: St John Choir Email Blast 11/30

Greetings all.
Congratulations on the initial week of the Greek Antiphon Liturgy. It went
well, but keep practicing!

Quick note for this week: In addition to Wednesday's Daily Vespers, we
have two services for our Patron and Protector, St John of Damascus. We
will have Great Vespers w/Litya Thursday evening 6pm and Festal Liturgy on
Friday morning 9am. Here is the link to the music:
St John of Damascus Choir - This Week @ St. John's
<https://sites.google.com/view/st-john-of-damascus-choir/this-week-st-johns>

We will soon start working on Nativity music. You will find the troparion
here.
St John of Damascus Choir - Choir Practice & Prep
<https://sites.google.com/view/st-john-of-damascus-choir/calendarschedule/choir-practice-prep>
--
Blessings,
J & C

---- Google Site "This Week @ St. John's" (fetched 2026-11-30) ----
Services This Week
- Daily Vespers 12/2          -> Drive 1912Hl7EsLGB1Xwxsdm6kQ7bItL1Inwb7  "12.02.26 Daily Vespers.pdf" (8 pp)
- Great Vespers w/Litya 12/3 (Patronal Feast) -> Drive 1SYwll28qgNb0okKZ2wD-ktX7Q_hslbKh "12.03 GV wLitya St John of Damascus.pdf" (7 pp)
- Festal Liturgy 12/4 (Patronal Feast)       -> Drive 1H2w9PjH7nFXWI4IRluFTSu_gOuPnIMFp "12.04 Festal Liturgy St John of Damascus.pdf" (6 pp)
"Warm-up begins 30 minutes prior to each service. ... If you are unable to make it to warm-up, Fr. Joshua prefers you not sing that service."
(Renamed on intake: "12.03 GV wLitya St John of Damascus.pdf" -> "12.03 Great Vespers wLitya St John of Damascus.pdf"; the parser does not know "GV".)

## Directives

<!-- One row per instruction in the body that affects what we render.
     PROPOSED only — nothing here is applied. Route via /choir-correction. -->

| Directive | Proposed branch | Blast radius | Confidence | Status |
|---|---|---|---|---|
| "we have two services for our Patron and Protector, St John of Damascus" — St John is the **principal** commemoration 12-03 eve / 12-04 for Tyler, outranking Hotovitzky and Barbara | rubric-flag (patron-of-temple precedence at Vespers + Liturgy) | Tyler only | high | proposed |
| "Great Vespers w/Litya Thursday evening 6pm" — Great Vespers **with Litya, not an All-Night Vigil** (no Matins); we serve `allNightVigil` on 12-03 | rubric-flag (service flavour for the patronal eve) | Tyler only | high | proposed |
| "Festal Liturgy on Friday morning 9am" — festal (saint's) propers, not the Friday weekday set | rubric-flag / Liturgy propers for the patron | Tyler only | high | proposed |
| "Wednesday's Daily Vespers" — standing weekday DV, civil evening 12-02 (content 12-03, Prophet Zephaniah) | none — mapping only | — | high | confirmed by mapping |
| "Congratulations on the initial week of the Greek Antiphon Liturgy" — confirms the seasonal Liturgy #2 layer (11-29 → 2027-03-14) is in use; does it apply to a WEEKDAY festal Liturgy? | question for Connie | Tyler only | medium | open |
| "We will soon start working on Nativity music" — forward prep, no render change yet | none | — | — | noted |
