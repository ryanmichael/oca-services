'use strict';

/**
 * The source address (GL-134) of a slot's own psalm VERSE, as opposed to its
 * hymn: an Aposticha slot can carry `verse: '…'` (a feast's proper verses,
 * read from great-feast-variants.json / menaion-aposticha-verses.json, or
 * written into a calendar generator). The verse is a bare string, so its
 * address rides on the slot under this Symbol key — copied by spread,
 * invisible to JSON, like every address (server-lib/sources/src-address.js).
 */
const VERSE_SRC = Symbol.for('gladsomelight.verseSrc');

module.exports = { VERSE_SRC };
