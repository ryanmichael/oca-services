# Feature: choosing between a hymn row's label and its slot's

## Problem

A Vespers slot carries one label — the principal commemoration's title — over N
stichera. On a day where one commemoration hosts two saints' hymns, that title is
wrong for some of them. On 2026-08-30 all seven menaion stichera at Lord, I Call,
plus the Glory and the Aposticha Glory, printed as **"Saint Alexander, Patriarch
of Constantinople"** — including the four that are the Forerunner's.

## What N3 prescribed, and why it is wrong

The backlog's fix was `s.label || primary.title` at seven sites in
`server-lib/assemble/for-date.js`. **Do not do that**, and none of those seven
lines changed. A blanket "row label wins" is a downgrade almost everywhere: most
labelled rows carry a generic category incipit — "the holy martyrs", "the
venerable one", "the feast" — which is strictly less informative on a choir sheet
than the title the slot already supplies. Measured: 1,451 of 2,390 labelled
lordICall rows.

The choice is a **rendering** decision, and it already had a home:
`lord-i-call.js` had a `mixedSlots` mechanism for exactly this, added for the
2026-08-16 Dormition/Image case. It did not fire on 8-30 because its
`labelSubject` only understood the `(for X)` / `from X` form and returned null
for the entire bare-descriptor family.

## Rule

`assemblers/_shared/hymn-label.js` holds the rule; `lord-i-call.js` and
`aposticha.js` both consume it, so the two cannot drift apart again.

1. **`labelSubject(label)`** — the subject a label names, or null. Reads both the
   `(for X)` / `from X` form and the bare descriptor (`the holy forerunner`).
   Slot markers (`Glory`, `Theotokion`) return null; admitting them would make
   every slot holding a Glory row look mixed.
2. A slot is **mixed** when its hymns name more than one distinct subject.
3. In a mixed slot, **`preferRowLabel(row, slot)`** picks per hymn: the slot's
   title when the row belongs to the slot's own commemoration — detected by a
   shared content word, allowing containment so `feast` matches `Afterfeast` —
   and the row's own label otherwise. A row whose label has no content words can
   never outrank a title.
4. Genre and book words (`stichera`, `troparion`, `triodion`, …) are stopwords.
   They name the kind of hymn, never its subject.
5. The Aposticha **"Now and ever"** slot keeps the narrow rule: only an explicit
   `(for X)` / `from X` label may override its structural heading.
5a. **Aposticha numbered stichera** (2026-12-15, GL-004) print the slot's
   title unless the SECTION is mixed: its Menaion rows (numbered, Glory, Now)
   name two or more commemorations in the explicit `(for X)` form
   (`forSubject`; `from X` and bare descriptors do not count). In a mixed
   section a numbered Menaion row with its own `(for X)` label goes through
   `preferRowLabel` like a Lord I Call mixed slot. Only 12-31 evening meets
   the test: St. Basil's three `(for St. Basil, by …)` beside the
   Circumcision's Now `(for the Circumcision)`; they printed under "The
   Circumcision of our Lord…". Wider forms were measured over 2026–2027 and
   rejected: every numbered row competing moved 28 dates (Triodion,
   Pentecostarion); Menaion slots only moved 10, printing `From the
   Pentecostarion` over 6-23/6-28's mis-keyed rows and `the holy apostle`
   over 11-21's Entry hymns (Tyler).

6. **Feast-window slots** (2026-12-13). A slot titled `Afterfeast of …`,
   `Forefeast of …`, `Prefeast of …` or `Leavetaking of …` gets a per-row rule
   even when it is not mixed: the feast's commemoration row also hosts the
   co-celebrated saint's hymns, so the feast's title is never their true owner.
   `preferRowLabelInFeastWindow` decides:
   - a row whose subject is the feast (`the feast`, `(for the Feast, by …)`)
     keeps the title — under `Leavetaking` that word test is needed, because
     `preferRowLabel` finds no shared word;
   - numbered stichera: otherwise `preferRowLabel`;
   - **the Glory: only an explicit `(for X)` / `from X` label may win.** Over
     2026–2027 the feast-window Glory row is usually the FEAST's doxastikon
     carrying the saint's bare descriptor by scrape bleed (01-08 "The hosts of
     the angels today" labelled `the holy martyr`; 09-16 "Exalted today, the
     Tree of life" labelled `the holy martyrs`), while every true saint's Glory
     in the sweep used the explicit form.

7. **Printed form of a winning row label** (2026-12-13). Rules 1–6 decide
   WHICH label prints. When it is the row's own, it prints through
   `formatRowLabel`, by way of `printedLabel(chosen, row, slot)` at the four
   sites that can print a row label: the numbered stichera and the Glory in
   `lord-i-call.js`, `preferOwn` and `preferOwnAtNow` in `aposticha.js`.
   `printedLabel` formats only when the choice IS the row label and differs
   from the slot's. A slot title, or whatever else the choice returned, passes
   through verbatim. Neither the stored label nor the choice changes.

   The stored label is the St Sergius scrape's header line, verbatim. Besides
   the subject it carries a melody incipit (`(for St. Gregory)(O venerable
   father)`), a genre word, sometimes glued (`Idiomela(for the Founding)`),
   a composer (`(for St. Nicetas, by Theophanes)`), a book (`(from the
   Menaion, for St. Eudocimus)`) or a rubric (`(for the Martyrs, in the Tone
   of the week)`). All of these print as **`<Preposition> <subject>`**:
   `For St. Gregory`, `For the Founding`, `For St. Nicetas`,
   `For St. Eudocimus`, `For the Martyrs`.

   - **Subject precedence:** `for X` / `to X` first, then `from X`. So
     `(from the Menaion, for St. Eudocimus)` names the saint, and
     `(from the Lenten Triodion, by Joseph)`, which has only a book, prints
     `From the Lenten Triodion`. The preposition is kept, capitalised:
     `(to the Apostles, by Joseph)` prints `To the Apostles`.
   - **The composer is dropped, always.** Only some rows carry one (123 of the
     708 explicit `for X` labels; 54 of the 120 `for the Feast` ones), so keeping it would make attribution look
     arbitrary from one hymn to the next. The label's job is the one rules
     1–6 decide on, which is WHOSE hymn this is. Rule 6 already treated a
     raw composer attribution printed on five Leavetakings as a defect.
     Cost: on Lenten weekdays the Triodion's Joseph and Theodore sets both
     print `From the Triodion`.
   - **The melody incipit is dropped.** The tone prints from the block's
     `tone`, and the podoben is not printed anywhere else either.
   - **Unchanged:** a label with no parenthesis, genre word or `by …`. That
     covers the whole bare-descriptor family (`the holy martyr Agathonicus`,
     `the venerable one`); no stored bare descriptor carries residue. Plain
     names (`St. Hilarion`) and slot markers (`Theotokion`, `Glory`) are also
     left alone.
   - **Unchanged: a label that names no subject.** A bare melody (`(With what
     crowns)`) or a composer alone (`(by Byzantius)`): stripping it would
     print a melody as if it were a title, or print nothing. These win today
     only in mixed slots (2026-07-18, 2026-12-12, 2027-11-13 eves), and that
     is a choice-rule question, not a formatting one (open, below).

## Invariants

- **INV-1** — 8-29 Lord, I Call: the Forerunner's stichera are not labelled for
  the hierarchs, and vice versa. Anchored on hymn TEXT, so it cannot pass on a
  relabelled wrong hymn.
- **INV-2** — 8-29 Aposticha Glory is labelled for the Forerunner.
- **INV-3** — a bare descriptor never displaces the principal's own title:
  2026-10-16 keeps "Prophet Hosea" on Hosea's hymns while the co-commemorated
  saint's carry "the venerable martyr".
- **INV-4** — the Aposticha "Now and ever" keeps its structural label against a
  mis-keyed row: 2026-11-27 row 9466 is a Theotokion carrying the label "the
  venerable martyr".
- **INV-5** — an explicit `(for X)` label still wins at "Now and ever":
  2026-08-16 sings the Dormition's sticheron there and the Image's at the Glory.
- **INV-6** — `labelSubject` reads both forms and rejects slot markers.
- **INV-7** — `preferRowLabel` keeps the slot title for the slot's own subject,
  including the containment and genre-stopword cases.

- **INV-11** — feast window, stichera: 2026-01-12 Hermylus and 2026-08-20
  Thaddeus print their saint, not the Afterfeast.
- **INV-12** — feast window, Glory, explicit form: 2026-01-12's Holy Fathers'
  Glory prints "(for the Holy Fathers slain at Sinai and Raithu)".
- **INV-13** — feast window, Glory, bare descriptor: 2026-01-08 and 2026-09-16
  feast doxastika keep the feast's title over their bleed labels.
- **INV-14** — a Leavetaking keeps its title over `(for the Feast…)` rows.
- **INV-15** — `isFeastWindowTitle` / `preferRowLabelInFeastWindow` cases.

- **INV-16** — `formatRowLabel`: the residue forms above print their subject;
  bare descriptors, plain names, slot markers and subject-less labels do not
  change.
- **INV-17** — `printedLabel` formats a winning row label and never a slot
  title, including a slot titled with the raw row string.
- **INV-18** — 2026-01-09 eve, base and Tyler: Gregory of Nyssa's three
  stichera and both Glories print `For St. Gregory` (anchored on text). The
  Octoechos rows keep `Octoechos`.
- **INV-19** — 2027-09-12 eve: the Founding's three idiomela and both Glories
  print `For the Founding` (genre word and both composers gone); the
  Aposticha "Now and ever" prints `For the Forefeast`.
- **INV-20** — 2026-09-14 Nicetas' Glory prints `For St. Nicetas`; 2026-03-06's
  Octoechos slot title `For the Martyrs (in the Tone of the week)`, which the
  formatter WOULD rewrite, prints verbatim, and so does 2026-08-05's
  parenthesised Transfiguration title.

- **INV-3 / INV-4 of `aposticha-jan01.test.js`** — rule 5a: 12-31 evening's
  Aposticha headings by position (base and Tyler, Vespers and Vigil), and the
  narrowness guard (6-23/6-28 numbered stichera never print a book heading).

Falsified 2026-12-13 (printed form): `printedLabel` returning its input fails
INV-17..20; formatting every chosen label fails INV-17; formatting the plain
slot-title branch in lord-i-call.js fails INV-20.

Falsified 2026-12-13: reverting lord-i-call.js fails INV-11/12; ignoring
`explicitOnly` fails INV-13/15; dropping the feast-subject test fails INV-14/15.

## Blast radius

45 of 365 days change, labels only — no text, tone, order or slot count moves.
Most are a parenthetical melody incipit giving way to the real title
("(for St. Athanasius) (As one valiant among the martyrs)" → "Saint Athanasius
the Great, Archbishop of Alexandria"). The rest replace a *false* specific title
with a *true* but vaguer descriptor, which is the point.


**Feast-window rule (2026-12-13):** 2026–2027, every Vespers eve, base and
Tyler — 75 base label changes on 34 eves, labels only. Every one names the
saint whose hymn it is (George, Gregory, Hermylus, Dometius, Photius,
Thaddeus, Agathonicus, Luppus, Anysia, the Seventy, the Founding, and the
explicit-form Glories of Seraphim, the Forerunner, Eudocimus, Tikhon,
Nicetas, Catherine, the Righteous Ones, the Image, the Sinai fathers). It
needed migration `2026-12-13-afterfeast-saint-labels.sql` to name the saint
on 11 rows. The parish-selection baseline confirms it independently: 01-10,
01-13, 07-31 and 08-22 now print the Glory saint the ocanwa parish sings.

**Printed form (2026-12-13):** 2026–2027, every Vespers eve (civil dates
2026-01-01..2027-12-31), base and Tyler, every Lord I Call and Aposticha hymn
block: 528 label changes, 89 distinct before→after pairs, 190 date×config
renders. Zero changes to id, section, source, text or order. Every pair was
read: each one strips a melody, genre word, composer, book or rubric down to
its subject. The parish-selection baseline (`--check`) is unchanged, 56/56
with 0 new and 0 resolved. Its keys hold no label strings, so it needed no
refresh.

Still raw after this change, and out of its reach:
- **Tyler 2026-09-30 eve** (Protection and Romanus): 8 blocks print `(for the Protection)…` / `(for St. Romanus)`. On
  that path the SLOT title is itself the raw row label, copied upstream
  (`server-lib/assemble/service-set.js` builds spec hymns with
  `label: row.label`), and a slot title is not reformatted. The fix belongs
  where the slot title is built.
- **Melody-only row labels that win in a mixed slot:** 2026-07-18 `(Oh, the
  Marvelous Wonder)` ×3, 2026-12-12 `(With what crowns)` ×3 + `(Thou hast
  given a sign)`, 2027-11-13 `(Having placed all their hope)` ×3 +
  `(by Byzantius)`. `preferRowLabel` reads a melody's words as a subject that
  differs from the slot's, so the melody wins. That is a choice-rule
  question. A stored `(St. Gregory)`-style label (a subject in parentheses,
  with no "for") is indistinguishable from a melody by shape, which is why
  the formatter leaves both alone.

## Known consequence: bad label data is now visible

Where a row's descriptor wins, whatever is in the DB prints. Three artifacts this
surfaced, all pre-existing and none created by this change:

- ~~`the holy unmecinaries` (6-27) and `the holy unmercinaries` (10-31) — typos.~~
  **Fixed 2026-10-31**, 13 rows. Caught only when the choir director's packet for
  11-01 was being checked and the Aposticha Glory printed
  `the holy unmercinaries` — no structural rule inspects a label's text.
- ~~`the holy martyr: 4` (7-29) — a glued footnote digit, the N6 class.~~
  **Fixed 2026-10-31**, 38 rows across six descriptors. The importer glues the
  digit with either separator (`the holy martyr: 4`, `the great martyr; 3`); a
  colon-only sweep misses `the great martyr; 3` and `the holy icon; 4`.
  Every stripped row merged into an already-correct group (`the holy martyr`
  went 144 → 158), which is what confirmed the bare descriptor was the intended
  value rather than a guess.
- Row 9466 (11-28) — a Theotokion labelled `the venerable martyr`. INV-4 guards
  the rendering; the row itself is still wrong. **Still open** — a wrong
  descriptor, not a parse artifact, so it needs liturgical judgement rather than
  a sweep.

Both fixed families are now guarded by `test/contracts/hymn-label-hygiene.test.js`,
which asserts the stored label's *shape* (no trailing footnote digit, no
misspelling) and pins the four labels that legitimately contain a digit so the
first two rules cannot pass vacuously.

One label is still truncated mid-word — `(from the 2nd Canon of Pentecost, by John of`
— a separate importer defect, untouched here.
