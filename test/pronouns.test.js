'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { applyYouYour, resolvePronoun } = require('../server-lib/assemble/pronouns');

test('applyYouYour: "didst <verb>" → simple past (not "did <verb>")', () => {
  assert.equal(applyYouYour('Thou didst descend to hell'),      'You descended to hell');
  assert.equal(applyYouYour('Who didst come in these last days'),'Who came in these last days');
  assert.equal(applyYouYour('Thou didst overthrow the gates'),   'You overthrew the gates');
  assert.equal(applyYouYour('for Thou didst know all things'),   'for You knew all things');
  assert.equal(applyYouYour('Thou didst appoint repentance'),    'You appointed repentance');
});

test('applyYouYour: negation keeps the base verb ("did not forsake")', () => {
  assert.equal(applyYouYour('Thou didst not forsake us'), 'You did not forsake us');
});

test('applyYouYour: existing thee/thy/hast rules still hold', () => {
  assert.equal(applyYouYour('By Thy Cross Thou hast saved us'), 'By Your Cross You have saved us');
  assert.equal(applyYouYour('I cry to Thee'),                   'I cry to You');
});

test('resolvePronoun: explicit ?pronoun wins > parish defaultPronoun > "tt"', () => {
  // explicit query param always wins
  assert.equal(resolvePronoun({ pronoun: 'yy' }, { defaultPronoun: 'tt' }), 'yy');
  assert.equal(resolvePronoun({ pronoun: 'tt' }, { defaultPronoun: 'yy' }), 'tt');
  // no query param → parish/overlay default
  assert.equal(resolvePronoun({}, { defaultPronoun: 'yy' }), 'yy');
  assert.equal(resolvePronoun({}, { defaultPronoun: 'tt' }), 'tt');
  // no query, no parish default → traditional
  assert.equal(resolvePronoun({}, {}),   'tt');
  assert.equal(resolvePronoun({}, null), 'tt');
  // an invalid query value falls through to the parish default
  assert.equal(resolvePronoun({ pronoun: 'bogus' }, { defaultPronoun: 'yy' }), 'yy');
});

// ── A bare adverb between "didst" and its verb (2026-10-05) ───────────────────
//
// The rule carried an intervening -ly adverb through and conjugated the verb
// after it ("didst voluntarily endure" → "voluntarily endured"), but an adverb
// WITHOUT -ly was not recognised, so it landed in the verb slot and went through
// verbToPast. 13 stored rows served "You evered instruct" and "you alsoed pray"
// to every parish on the modern register — ungrammatical text in a rendered
// service, not a lint nit.
//
// The fix also had to guard the -ly re-read branch: that branch exists for
// "didst multiply the loaves", where the verb itself ends in -ly and gets
// mis-captured as the adverb. Applying it to a BARE adverb turned
// "didst alone in" into "aloned in", so it now fires only on an -ly token.
test('applyYouYour: a bare adverb after didst keeps its place and the VERB takes the past', () => {
  assert.equal(applyYouYour('Thou didst ever instruct thyself'), 'You ever instructed yourself');
  assert.equal(applyYouYour('for whom thou didst also pray'),    'for whom you also prayed');
  assert.equal(applyYouYour('Thou didst never cease'),           'You never ceased');
});

test('applyYouYour: "didst <adverb>" with no following verb falls through to "did"', () => {
  // "the deeds thou didst alone in the Lord" — `alone` modifies didst itself and
  // no verb follows, so the preposition must not be conjugated ("alone ined").
  assert.equal(applyYouYour('the deeds thou didst alone in the Lord'),
               'the deeds you did alone in the Lord');
});

test('applyYouYour: the -ly cases the bare-adverb fix must not regress', () => {
  assert.equal(applyYouYour('Thou didst voluntarily endure'), 'You voluntarily endured');
  // the verb is the -ly token here, not an adverb
  assert.equal(applyYouYour('Thou didst multiply the loaves'), 'You multiplied the loaves');
  assert.equal(applyYouYour('Thou didst not forsake us'),      'You did not forsake us');
});

test('applyYouYour: an -ly VERB before a reflexive is not read as an adverb', () => {
  // Same shape as "didst multiply the loaves" — the verb ends in -ly and gets
  // mis-captured as the adverb — but with a reflexive pronoun in the slot that
  // branch keys on. Before the fix: "You ally thyselfed mystically".
  assert.equal(applyYouYour('Thou didst ally thyself mystically'), 'You allied yourself mystically');
  assert.equal(applyYouYour('Thou didst humble thyself'),          'You humbled yourself');
});

test('applyYouYour: no adverb artifact survives anywhere in the stored corpus', () => {
  // The falsifiable form of the bug: sweep every stored hymn through the
  // transform and assert the output contains no conjugated adverb. Whole-word
  // match only — an earlier \w* version flagged "strengthened" via "thened".
  const { DatabaseSync } = require('node:sqlite');
  const path = require('node:path');
  const db = new DatabaseSync(path.join(__dirname, '..', 'storage', 'oca.db'), { readOnly: true });
  const ART = /\b(?:evered|alsoed|aloned|nevered|thused|soed|indeeded|nowed|thened|likewised|alreadyed|firsted|onlyed|agained)\b/;
  const found = [];
  let checked = 0;
  for (const tbl of ['stichera', 'troparia']) {
    for (const r of db.prepare(`SELECT id, text FROM ${tbl}`).all()) {
      if (!r.text) continue;
      checked++;
      const y = applyYouYour(r.text);
      if (ART.test(y)) found.push(`${tbl} ${r.id}: ${y.match(ART)[0]}`);
    }
  }
  assert.ok(checked > 10000, `only ${checked} rows swept — the check went vacuous`);
  assert.deepEqual(found, [], `adverb artifacts in rendered modern text:\n  ${found.join('\n  ')}`);
});

test('applyYouYour: every "thou …-est" verb loses the ending, adverbs and "who" kept', () => {
  // The old list had no "drive" or "cry": "thou drivest" rendered "you driv",
  // "thou criest" "you cri", and an adverb between them hid the verb entirely.
  assert.equal(applyYouYour('thou drivest away the demons'), 'you drive away the demons');
  assert.equal(applyYouYour('as thou criest'),               'as you cry');
  assert.equal(applyYouYour('Thou ever prayest for us'),     'You ever pray for us');
  assert.equal(applyYouYour('O thou who prayest for us'),    'O you who pray for us');
  assert.equal(applyYouYour('that Thou diest'),              'that You die');
  assert.equal(applyYouYour('that thou mightest save'),      'that you might save');
  assert.equal(applyYouYour('Now Thou lettest Thy servant'), 'Now You let Your servant');
  assert.equal(applyYouYour('thou becamest a vessel'),       'you became a vessel');
  // Not verbs: "the priest", a superlative run.
  assert.equal(applyYouYour('O Isidore, thou priest'),       'O Isidore, you priest');
});

test('applyYouYour: every -est form in the corpus converts to a whole word', () => {
  // The 2026-12-14 whole-year render found "You love righteousness and hat
  // iniquity" (Ps 44, an Alleluia verse), "the land whereon you liest" (Gen
  // 28:13) and "Pay me that you owest" (Mt 18:28). A scan of every -est form
  // after "thou"/"and" in the corpus and a year of renders found 16 more broken
  // bases. Each pair is the form and its modern base.
  const cases = {
    hatest: 'hate', liest: 'lie', owest: 'owe', approvest: 'approve',
    blasphemest: 'blaspheme', causest: 'cause', loosest: 'loose',
    persecutest: 'persecute', stonest: 'stone', cuttest: 'cut', emittest: 'emit',
    sittest: 'sit', fleddest: 'fled', forgavest: 'forgave', rannest: 'ran',
    spakest: 'spoke', spokest: 'spoke', swarest: 'swore',
  };
  for (const [form, base] of Object.entries(cases)) {
    assert.equal(applyYouYour(`that thou ${form}`), `that you ${base}`, form);
  }
  assert.equal(applyYouYour('Thou lovest righteousness and hatest iniquity'),
    'You love righteousness and hate iniquity');
  // A superlative after "and" stays one.
  assert.equal(applyYouYour('thou knowest the first and greatest'),
    'you know the first and greatest');
});

test('applyYouYour: the second verb under one "didst" goes to the past too', () => {
  // OCA's own text for every venerable: "thou didst take up the Cross and
  // follow Christ". Before: "you took up the Cross and follow Christ".
  assert.equal(applyYouYour('for thou didst take up the Cross and follow Christ'),
    'for you took up the Cross and followed Christ');
  assert.equal(applyYouYour('Thou didst rise from the east, but appear in the west'),
    'You rose from the east, but appeared in the west');
  assert.equal(applyYouYour('thou didst become sublime through thy humility,\nand fly on the wings'),
    'you became sublime through your humility,\nand flew on the wings');
  assert.equal(applyYouYour('Thou didst sanctify it and perfect it'), 'You sanctified it and perfected it');
  assert.equal(applyYouYour('thou drivest away the demons and endest strife'), 'you drive away the demons and end strife');
  assert.equal(applyYouYour('Now thou rejoicest and dancest with them'), 'Now you rejoice and dance with them');
});

test('applyYouYour: what "didst … and" must NOT turn', () => {
  // A noun that is also a verb is spelled "and didst struggle" in the data.
  assert.equal(applyYouYour('thou didst endure toil and labor'), 'you endured toil and labor');
  // Negation governs both: "did not take … and follow".
  assert.equal(applyYouYour('thou didst not take the gold and follow them'),
    'you did not take the gold and follow them');
  // An adjective pair, not a verb.
  assert.equal(applyYouYour('Thou didst shine as a radiant and perfect pillar'),
    'You shone as a radiant and perfect pillar');
  // An infinitive governs it: "the grace … to expel evil spirits and save".
  assert.equal(applyYouYour('thou didst receive the grace to expel evil spirits and save those'),
    'you received the grace to expel evil spirits and save those');
  // A participle clause: "having made … and become".
  assert.equal(applyYouYour('thou didst achieve, and having made thy mind the ruler and become'),
    'you achieved, and having made your mind the ruler and become');
  // The prayer's imperative after an "as" clause.
  assert.equal(applyYouYour('Save us, as Thou didst save the men of Nineveh,\nand make us partakers'),
    'Save us, as You saved the men of Nineveh,\nand make us partakers');
  // A superlative run, not a second verb.
  assert.equal(applyYouYour('thou lovest the sweetest and purest'), 'you love the sweetest and purest');
});

test('applyYouYour: -dst pasts and shalt/wert/canst convert', () => {
  // Before 2026-12-14 the modern register sang "if you desiredst sacrifice"
  // and "You shalt sprinkle me with hyssop" in Ps 50 at every Matins (704
  // renders a year), "you wert my hope" (Ps 60), "whereas you saidst" (Ps 89).
  const cases = [
    ['For if thou desiredst sacrifice, I would have given it', 'For if you desired sacrifice, I would have given it'],
    ['whereas thou saidst, Return, ye sons of men?', 'whereas you said, Return, you sons of men?'],
    ['thou liftedst me up on a rock', 'you lifted me up on a rock'],
    ['thou driedst up mighty rivers', 'you dried up mighty rivers'],
    ['thou girdedst thyself, and walkedst whither thou wouldest', 'you girded yourself, and walked whither you would'],
    ['thou takest up that thou layedst not down', 'you take up that you laid not down'],
    ['Thou shalt sprinkle me with hyssop', 'You shall sprinkle me with hyssop'],
    ['Then shalt thou be pleased', 'Then shall you be pleased'],
    ['because thou wert my hope', 'because you were my hope'],
    ['When Thou wert lifted as a lamb', 'When You were lifted as a lamb'],
    ['how canst thou wrap in swaddling-bands', 'how can you wrap in swaddling-bands'],
    ['thou who heardst the prayer', 'you who heard the prayer'],
    // Not a verb: the only other English words that end -dst.
    ['in the midst of thy feast', 'in the midst of your feast'],
    ['amidst the stones', 'amidst the stones'],
  ];
  for (const [tt, yy] of cases) assert.equal(applyYouYour(tt), yy, tt);
});
