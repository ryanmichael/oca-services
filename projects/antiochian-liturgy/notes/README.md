# One notes file per ticket

A ticket's findings, decisions with their reason, and dead ends go in
`GL-NNN.md` here, named after the ticket. A rework adds to the same file.
**Quote no licensed text here.**

Why: until 2026-12-22 every ticket wrote at the top of `../NOTES.md`, so
sibling branches conflicted there and finished work was sent back for it.
`../NOTES.md` keeps the older entries and anything that belongs to no single
ticket (rulings, permissions, letters).

Search both: `grep -rn "<word>" projects/antiochian-liturgy/NOTES.md projects/antiochian-liturgy/notes/`
