#!/usr/bin/env node
'use strict';

// Renders scripts/share-image/og-image.html to public/og-image.png (1200x630),
// the image link previews show. Run after editing the HTML:
//   node scripts/share-image/build.js
// Needs network access for the Google Fonts the card uses; it refuses to
// write the PNG if those fonts did not load, so a fallback-serif card can't
// ship by accident.

const path = require('path');
const { chromium } = require('playwright');

const SRC = path.join(__dirname, 'og-image.html');
const OUT = path.resolve(__dirname, '..', '..', 'public', 'og-image.png');

(async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
    await page.goto('file://' + SRC, { waitUntil: 'networkidle' });
    await page.evaluate(() => document.fonts.ready);
    const loaded = await page.evaluate(() =>
      document.fonts.check('600 64px Cinzel') && document.fonts.check('italic 36px "EB Garamond"'));
    if (!loaded) throw new Error('Cinzel / EB Garamond did not load; refusing to write a fallback-font image');
    await page.screenshot({ path: OUT, type: 'png' });
    console.log('wrote', path.relative(process.cwd(), OUT));
  } finally {
    await browser.close();
  }
})().catch(err => { console.error(err.message); process.exit(1); });
