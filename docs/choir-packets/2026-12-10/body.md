# Choir blast — 2026-12-10

**Subject:** St John Choir Email Blast 12/10

## Email text

From: Connie Russell <cjruss63@gmail.com>
Sent: 2026-12-10 18:51 UTC (Thu)
Subject: St John Choir Email Blast 12/10
Attachments: none (texts published on the choir Google Site)

Greetings all.
This coming week's music is posted: St John of Damascus Choir - This Week @
St. John's
<https://sites.google.com/view/st-john-of-damascus-choir/this-week-st-johns>

Please practice the Nativity pieces that are posted: St John of Damascus
Choir - Choir Practice & Prep
<https://sites.google.com/view/st-john-of-damascus-choir/calendarschedule/choir-practice-prep?authuser=0>

All Nativity services are posted as well: St John of Damascus Choir - Great
Feasts
<https://sites.google.com/view/st-john-of-damascus-choir/common-services/feasts/great-feasts?authuser=0>

Hope to see you all at services this weekend.
--
Blessings,
J & C

=== "This Week @ St. John's" page (fetched 2026-12-10) ===
Nativity of Our Lord and Savior Jesus Christ — December 25
Services This Week
  Great Vespers 12/12   -> drive 17P7SVGkRyd5LufwLc0oOEHoxJXiJnAsX
  Divine Liturgy 12/13  -> drive 1Xl3LbcA0D-Y2GddYN9_K04HtyIkmbPK3
  Daily Vespers 12/16   -> drive 1kO3ZIwpOfgOjXjwhkAWAG5qbh8RFwgnj
"Please be on time to all warmups so we can rehearse Nativity music: Nativity Prep Music, Nativity Services"
"Warm-up begins 30 minutes prior to each service. We will briefly rehearse the changeable music and provide any special instructions about the service. If you are unable to make it to warm-up, Fr. Joshua prefers you not sing that service."

## Directives

<!-- One row per instruction in the body that affects what we render.
     PROPOSED only — nothing here is applied. Route via /choir-correction. -->

| Directive | Proposed branch | Blast radius | Confidence | Status |
|---|---|---|---|---|
| "Great Vespers 12/12" — Saturday **civil evening** 12-12, content 12-13: **Sunday of the Holy Forefathers** (Dec 11–17 Sunday) + **Repose of Ven. Herman of Alaska** (Dec 13), Tone 3. Sheet pp. head "Dec 11-17 (Sunday)" / "DECEMBER 13". Our `/api/service` header labels the civil date (Mardarije, 12-12); body carries Forefathers ×12, Herman ×9 | none — mapping only | — | high | confirmed by mapping |
| "Divine Liturgy 12/13" — Forefathers troparion (T2) + Herman troparion (T4, "originally from the Moleben to St. Herman") + Herman kontakion (T3, from **9 August Glorification**) + Forefathers kontakion (T6, + Obikhod setting); Prokeimenon "Song of the Fathers" T4 + a Hierarchs' prokeimenon T7. Our render: Forefathers ×7, **Herman ×2 only** | none here — hand to `/choir-packet-review` (Herman's Liturgy share looks thin) | Tyler | medium | to review |
| "Daily Vespers 12/16" — standing Wednesday DV, **civil evening** 12-16, content 12-17: **Prophet Daniel and the Three Holy Youths** (sheet p.1 "December 17"). Our header labels the civil date (Haggai, 12-16); body carries Daniel ×12 | none — mapping only | — | high | confirmed by mapping |
| "Please practice the Nativity pieces that are posted" / "All Nativity services are posted as well" — Great Feasts page now holds the full Nativity set (12-24/12-25) | none now — **forward prep**: pull the Great Feasts Nativity sheets for a 12-24/12-25 packet review before the feast | Tyler | high | noted |
| Site page: "Warm-up begins 30 minutes prior to each service… If you are unable to make it to warm-up, Fr. Joshua prefers you not sing that service." — standing page text, not new | none | — | — | noted |
| Rector "This Week at St. John's – December 6": "Saturday - Akathist to St. Spyridon at 9:00 AM" (12-12) — a service with **no choir sheet** in this packet | none — outside the packet; check whether `service-catalog.js` carries a St Spyridon akathist if the parish wants it rendered | Tyler | low | noted |
| No apology / no missing-sheet signal — all three weekly services have sheets; the rector's 12-13 schedule email had not arrived at intake | none | — | — | noted |
