'use strict';

// Thee/Thy → You/Your substitution. Applied to assembled blocks when ?pronoun=yy.

// Simple-past forms for the "didst <verb>" construction. Without this, "Thou
// didst descend" modernizes to the stilted "You did descend" instead of the
// natural "You descended". Irregular verbs need an explicit map; regular verbs
// fall through to the -ed rule in verbToPast(). Keep base forms lowercase.
const IRREGULAR_PAST = {
  come:'came', become:'became', overcome:'overcame', arise:'arose', rise:'rose',
  give:'gave', forgive:'forgave', make:'made', take:'took', mistake:'mistook',
  forsake:'forsook', partake:'partook', bring:'brought', buy:'bought',
  think:'thought', seek:'sought', teach:'taught', catch:'caught', fight:'fought',
  send:'sent', spend:'spent', bend:'bent', lend:'lent', set:'set', put:'put',
  shed:'shed', cast:'cast', cost:'cost', cut:'cut', let:'let', shut:'shut',
  hurt:'hurt', burst:'burst', spread:'spread', bear:'bore', tear:'tore',
  wear:'wore', swear:'swore', fall:'fell', befall:'befell', hold:'held',
  behold:'beheld', uphold:'upheld', withhold:'withheld', lead:'led', feed:'fed',
  flee:'fled', find:'found', bind:'bound', grind:'ground', wind:'wound',
  see:'saw', foresee:'foresaw', speak:'spoke', break:'broke', wake:'woke',
  awake:'awoke', choose:'chose', freeze:'froze', hide:'hid', ride:'rode',
  write:'wrote', drive:'drove', smite:'smote', shine:'shone', sing:'sang',
  ring:'rang', spring:'sprang', drink:'drank', sink:'sank', begin:'began',
  swim:'swam', run:'ran', win:'won', spin:'spun', sit:'sat', spit:'spat',
  stand:'stood', understand:'understood', withstand:'withstood', meet:'met',
  keep:'kept', sleep:'slept', sweep:'swept', weep:'wept', creep:'crept',
  leave:'left', feel:'felt', deal:'dealt', kneel:'knelt', mean:'meant',
  hear:'heard', say:'said', pay:'paid', lay:'laid', slay:'slew', do:'did',
  undo:'undid', go:'went', undergo:'underwent', have:'had', eat:'ate',
  draw:'drew', withdraw:'withdrew', blow:'blew', grow:'grew', know:'knew',
  throw:'threw', overthrow:'overthrew', fly:'flew', lie:'lay', shake:'shook',
  strike:'struck', sting:'stung', cling:'clung', fling:'flung', swing:'swung',
  wring:'wrung', hang:'hung', dig:'dug', light:'lit', sell:'sold', tell:'told',
  foretell:'foretold', dwell:'dwelt', tread:'trod', build:'built', shoot:'shot',
  weave:'wove', overtake:'overtook', bid:'bade', forbid:'forbade', gird:'girded', rid:'rid', undertake:'undertook', wreak:'wrought',
};

// Words that can follow "didst" without being its main verb — leave these for
// the generic didst→did rule rather than trying to conjugate them.
// The prepositions matter when an adverb intervenes and no verb follows it at
// all: "the deeds thou didst alone in the Lord" must fall through to "did alone
// in", not conjugate the preposition into "alone ined".
// The reflexives belong here for the same reason as "the": they mark that an
// -ly token before them is the VERB, not an adverb. "Thou didst ally thyself"
// otherwise conjugated the pronoun and rendered "You ally thyselfed".
const NON_VERB_AFTER_DIDST = new Set(['thou','thee','you','ye','not','the','a','an',
  'in','on','of','to','for','with','by','at','from','unto','upon','as','and','or','but',
  'thyself','thyselves','myself','himself','herself','itself','ourselves','yourself']);

// Adverbs that sit between "didst" and its verb without carrying the -ly that
// the pattern below keys on. Without them "Thou didst ever instruct" ran the
// adverb through verbToPast and rendered "You evered instruct" — 13 stored rows
// served exactly that to any parish on the modern register.
const BARE_ADVERBS = ['ever','also','alone','never','indeed','now','then','thus',
  'so','still','again','likewise','already','only','first','even','often','always'];

function verbToPast(verb) {
  const v = verb.toLowerCase();
  if (IRREGULAR_PAST[v] !== undefined) return IRREGULAR_PAST[v];
  if (/e$/.test(v))            return v + 'd';               // create→created
  if (/[^aeiou]y$/.test(v))    return v.slice(0, -1) + 'ied'; // glorify→glorified
  // Final consonant doubles when the last syllable is stressed and ends
  // vowel+consonant: monosyllables (bud→budded, stop→stopped) and the
  // -fer/-mit/-pel/-cur/-bel/-cel classes (prefer→preferred, submit→submitted,
  // expel→expelled). Without this "didst prefer" rendered "prefered".
  if (/^[bcdfghjklmnpqrstvwxz]*[aeiou][bdgklmnprt]$/.test(v) && !/^(?:then|in|on|up|an|rid)$/.test(v)) return v + v.slice(-1) + 'ed';
  if (/(?:fer|mit|pel|cur|bel|cel|trol|rol)$/.test(v) && !/^(?:offer|suffer|differ|enter|visit|limit|edit|inherit|exhibit|prohibit|merit|profit|benefit|vomit|cancel|travel|level|model|label|chapel|gospel|counsel|marvel)$/.test(v)) return v + v.slice(-1) + 'ed';
  return v + 'ed';                                            // descend→descended
}

// ── "-est" verbs: second-person present (and the few archaic past) forms ─────
// One function turns any of them back into the modern base, instead of a list
// that grew one verb at a time: the old list had no "drive", "dance" or
// "rebuke", so "thou drivest" rendered "you driv" and "thou criest" "you cri".
const E_STEMS = /^(?:interced|rejoic|com|becom|overcom|illumin|preserv|believ|receiv|lov|giv|forgiv|mak|tak|hid|rid|liv|serv|sav|prais|rais|deserv|observ|creat|abid|guid|provid|rul|mov|prov|desir|inspir|requir|acquir|admir|restor|assur|ensur|endur|cur|pur|declar|prepar|compar|shar|spar|car|dar|bar|nam|blam|sham|tam|fram|shin|din|refin|defin|combin|confin|entwin|unit|invit|writ|smit|driv|danc|gaz|exud|purg|rous|wip|rebuk|inclin|dispens|dispers|distribut|contemplat|demonstrat|radiat|celebrat|consecrat|illuminat|mediat|venerat|elevat|liberat|chang|judg|plac|escap|clos|us|refus|accus|excus|oppos|impos|suppos|compos|expos|despis|cloth|breath|sooth|bath|approv|blasphem|caus|hat|loos|persecut|ston)$/;
// Irregular and short forms. "liest"/"owest" are under isVerbEst's length floor
// and rendered "you liest", "you owest" (Gen 28:13, Mt 18:28); the past forms
// below lost their stem ("you forgav", "you rann", "you spak").
const PAST_EST = { becamest:'became', camest:'came', madest:'made', gavest:'gave',
  tookest:'took', sangest:'sang', knewest:'knew', broughtest:'brought',
  taughtest:'taught', drewest:'drew', leddest:'led', diest:'die', goest:'go',
  seest:'see', doest:'do', mayest:'may', mightest:'might', canst:'can',
  wouldest:'would', shouldest:'should', couldest:'could',
  liest:'lie', owest:'owe', forgavest:'forgave', fleddest:'fled', rannest:'ran',
  spakest:'spoke', spokest:'spoke', swarest:'swore' };
// A doubled consonant before -est is the spelling of a short stressed syllable
// ("settest", "dispellest"), not part of the stem.
const DOUBLED_EST = /^(?:sett|lett|conferr|dispell|compell|expell|repell|propell|forgett|begett|bidd|ridd|regrett|submitt|admitt|committ|permitt|preferr|referr|transferr|deferr|occurr|incurr|recurr|ledd|cutt|emitt|sitt)$/;
// -est words that are not verbs: "the priest", "earnest", "made manifest",
// and a superlative after "and" ("the first and greatest").
const NON_VERB_EST = /^(?:rest|best|west|lest|nest|test|jest|vest|zest|guest|quest|chest|crest|feast|east|least|beast|breast|priest|earnest|honest|modest|manifest|harvest|interest|contest|request|tempest|behest|conquest|forest|midst|blest|greatest)$/i;
function isVerbEst(form) {
  if (PAST_EST[form.toLowerCase()]) return true;      // diest, goest: short but verbs
  return !NON_VERB_EST.test(form) && form.length > 5;
}
function estToBase(form) {
  const f = form.toLowerCase();
  if (PAST_EST[f]) return PAST_EST[f];
  const s = f.slice(0, -3);
  if (DOUBLED_EST.test(s)) return s.slice(0, -1);
  if (/i$/.test(s)) return s.slice(0, -1) + 'y';      // criest → cry, glorifiest → glorify
  if (/u$/.test(s)) return s + 'e';                    // subduest → subdue
  return E_STEMS.test(s) ? s + 'e' : s;
}
const EST_ADVERBS = 'always|also|now|ever|not|truly|alone|still|thus|then|once|again|even|indeed|never|already|first|forever|too|so|today|often|together|[a-z]+ly';

// ── Coordination: the second verb of "thou didst X … and Y" ──────────────────
// Liturgical English lets one "didst" govern two verbs: "for thou didst take up
// the Cross and follow Christ" (OCA's own text for every venerable). The
// didst rule turns the first into the past and left the second bare: "you took
// up the Cross and follow Christ". A bare verb after "and", in a clause a
// "thou … didst" governs, goes to the past too — but only a verb on this list.
// Words that are as often nouns ("struggle", "offer", "love", "light",
// "fight", "labor", "delight") are left off on purpose: "thou didst endure
// toil and labor" must not become "labored". Stored text spells those out
// as "and didst struggle", which the didst rule already reads.
const COORD_VERBS = new Set(('follow become come give take make bring seek teach send behold flee ' +
  'forsake partake overcome overthrow withdraw foretell slay write speak choose begin receive reveal ' +
  'preserve reach enter establish settle gather tend endure obtain proclaim confirm appear abolish ' +
  'quench suffer remain despise reject flourish provide glorify transform distribute hasten contend ' +
  'subdue restore live serve strengthen instruct adorn acquire attain heal save raise trample ' +
  'enlighten destroy illumine drive stand keep lay shine dwell perfect revile anoint place gain ' +
  'fly draw confess finish check alleviate institute cause silence present humble leave go win ' +
  'bear grow spring grind weave tread shoot inherit expound divide walk strip vanquish drown ' +
  'imitate sound show find say build lead free please bid wear deny cleanse direct protect ' +
  'entrust renounce scorn spurn convert baptize sanctify ordain crown preach').split(' '));
// Also adjectives: "a radiant and perfect pillar". As verbs they take an object
// ("and perfect thy whole life", "and perfect it"), so they move only then.
const COORD_ADJ = /^(?:perfect|humble|present|free|direct|sound|still|clean|open|clear|warm|calm|right|full)$/;
const COORD_OBJECT = /^\s+(?:thy|thine|thyself|his|her|its|their|our|my|it|him|them|us|me|the|a|an|all|every|this|these|those)\b/;
// An infinitive between "didst" and "and" governs the second verb instead:
// "didst receive the grace … to expel evil spirits and save those",
// "receiving the power to work miracles and heal diseases". "To" before a
// noun ("didst speak to one dead … and transform") is no infinitive.
const INFINITIVE_EXTRA = new Set(['work','expel','be','do','see','cure','help','pray','fight','labor','struggle','heal','die','suffer','dwell']);
const hasInfinitive = (s) => [...s.matchAll(/\bto\s+([a-z]+)/g)].some(m => COORD_VERBS.has(m[1]) || INFINITIVE_EXTRA.has(m[1]));
const CLAUSE_SUBJECT = /\b(?:we|they|he|she|who|which|that|whom|whose|I|ye|you|those|these|God|Christ|He|She|They|We|was|were|is|are|hath|has|have|had|having|art|wast|hast|dost|doth)\b/;
function coordinate(text) {
  return text.split(/([.;:!?]+)/).map((clause, i) => {
    if (i % 2 === 1 || !/\b[Tt]hou\b/.test(clause)) return clause;
    return clause.replace(/(\b(and|but)\s+(?:(?!(?:fly|apply|multiply|rely|reply|supply|ally)\b)(?:[a-z]+ly|also|then)\s+)?)([a-z]+)\b/g, (all, pre, conj, w, off) => {
      const before = clause.slice(0, off);
      const g = [...before.matchAll(new RegExp(`\\b[Tt]hou(?:\\s+who)?((?:\\s+(?:${EST_ADVERBS}))*)\\s+(didst|[a-z]+est)\\b`, 'g'))].pop();
      if (!g) return all;
      const between = before.slice(g.index + g[0].length);
      if (CLAUSE_SUBJECT.test(between)) return all;
      // "did not take … and follow" keeps both bare; "but" turns its verb
      // ("didst not care for thy body, but valiantly give thyself up").
      if (conj === 'and' && /^\s+not\b/.test(between)) return all;
      const after = clause.slice(off + all.length);
      // "Save us … as Thou didst save the men of Nineveh, and make us partakers":
      // the "as" clause ends at the comma and the prayer's imperative goes on.
      if (/\b(?:as|when|since|because|if)\s*$/i.test(before.slice(0, g.index)) && /,\s*$/.test(before)
          && /^\s+(?:us|me|my|our)\b/.test(after)) return all;
      if (g[2] === 'didst') {
        if (!COORD_VERBS.has(w) || hasInfinitive(between)) return all;
        if (COORD_ADJ.test(w) && !COORD_OBJECT.test(after)) return all;
        return pre + verbToPast(w);
      }
      // "thou drivest away … and endest", "thou rejoicest and dancest": a second
      // -est verb. A superlative run after the verb ("… the sweetest and
      // purest") is not, so the word before "and" must be the verb itself.
      if (conj === 'and' && /est$/.test(w) && isVerbEst(w) && isVerbEst(g[2])
          && (!/est\s+$/.test(before) || /^\s*$/.test(between))) return pre + estToBase(w);
      return all;
    });
  }).join('');
}

const YOU_YOUR_RULES = [
  // "didst <verb>" → simple past (before the generic Didst→Did below).
  // "didst not <verb>" stays "did not <verb>" (English negatives keep the base
  // verb). A non-verb after "didst" (inversion "didst thou…") is left alone.
  // An intervening -ly adverb ("didst voluntarily endure") is carried through
  // untouched and the verb AFTER it is conjugated — otherwise the adverb itself
  // gets run through verbToPast and yields "voluntarilied".
  [new RegExp(`\\b([Dd])idst\\s+(not\\s+)?([A-Za-z]+ly\\s+|(?:${BARE_ADVERBS.join('|')})\\s+)?([A-Za-z]+)`, 'g'),
   (m, d, neg, adv, word) => {
    const did = d === 'D' ? 'Did' : 'did';
    // A verb ending in -ly ("didst multiply the loaves") gets mis-captured as the
    // adverb; the giveaway is a non-verb landing in `word`. Re-read the -ly token
    // as the verb and hand `word` back to the output untouched. Only an -ly token
    // can be a verb in disguise — a bare adverb never is, and re-reading one
    // turned "didst alone in" into "aloned in".
    let tail = '';
    if (adv && /ly$/.test(adv.trim()) && NON_VERB_AFTER_DIDST.has(word.toLowerCase())) {
      tail = adv.slice(adv.replace(/\s+$/, '').length) + word; // the original spacing + "the"
      word = adv.replace(/\s+$/, '');
      adv  = null;
    }
    if (neg) return `${did} not ${adv || ''}${word}${tail}`;
    if (NON_VERB_AFTER_DIDST.has(word.toLowerCase())) return m;
    let past = verbToPast(word);
    // Adverb keeps its position: "didst voluntarily endure" → "voluntarily endured",
    // so a leading capital belongs on the adverb, not on the verb.
    if (d === 'D') {
      if (adv) adv = adv.charAt(0).toUpperCase() + adv.slice(1);
      else     past = past.charAt(0).toUpperCase() + past.slice(1);
    }
    return (adv ? adv : '') + past + tail;
  }],
  // Predicate-nominative Thine first (before general Thine → Your). "Thine" is
  // possessive ("Your") only when it modifies a noun; standing alone as the
  // predicate it is "Yours". Both orders occur — "Thine is the kingdom" and
  // "The heavens are Thine" (Ps 88:12, the Transfiguration Third Antiphon).
  [/\bThine(?=\s+(?:is|are)\b)/g,       'Yours'],
  [/\bthine(?=\s+(?:is|are)\b)/g,       'yours'],
  // Trailing predicate: "…are Thine.", "…also is Thine;" — no following noun.
  [/\b(are|is|art|was|were)\s+Thine\b(?!\s+[a-z])/g, '$1 Yours'],
  [/\b(are|is|art|was|were)\s+thine\b(?!\s+[a-z])/g, '$1 yours'],
  // Standalone before punctuation or end of text: "thee and thine,", "…is
  // thine." — nothing follows for it to modify, so it is "yours". Seen on
  // 9-20 Eustathius LIC 6 ("have now received you and yours") — the yy→tt
  // store wrote "thee and thine" and the render came back "you and your".
  [/\bThine\b(?=\s*(?:[,.;:!?)\/]|$))/g, 'Yours'],
  [/\bthine\b(?=\s*(?:[,.;:!?)\/]|$))/g, 'yours'],
  // Generic "thou <verb>est" → "you <verb>": the subject pronoun pins the
  // -est as a verb ending, not a superlative ("thou standest" vs "the greatest").
  // An adverb may stand between ("thou ever prayest", "thou always
  // protectest"), and the relative keeps the person ("thou who wipest away"):
  // before 2026-12-13 neither was read, and both rendered half-converted —
  // "You ever prayest", "you who wipest" — on the modern register.
  [new RegExp(`\\b([Tt]hou)((?:\\s+who)?)((?:\\s+(?:${EST_ADVERBS}))*)\\s+([A-Za-z]+est)\\b`, 'g'), (m, thou, who, advs, form) => {
    if (!isVerbEst(form)) return m;
    const base = estToBase(form);
    const out = form.charAt(0) !== form.charAt(0).toLowerCase() ? base.charAt(0).toUpperCase() + base.slice(1) : base;
    return `${thou === 'Thou' ? 'You' : 'you'}${who}${advs} ${out}`;
  }],
  // Pronouns
  [/\bThou\b/g,    'You'],     [/\bthou\b/g,    'you'],
  [/\bThee\b/g,    'You'],     [/\bthee\b/g,    'you'],
  // "Ye" is the PLURAL subject — "ye destroyed the cults of evil demons",
  // addressed to the apostles. It modernizes to "you" exactly as "thou" does.
  // Without this rule a plural-addressed hymn kept its "ye" in modern register
  // while every singular pronoun beside it became "you", so the one archaism
  // left standing read as a typo. Liturgical English has no "ye olde" article,
  // so the bare word is always the pronoun here.
  [/\bYe\b/g,      'You'],     [/\bye\b/g,      'you'],
  [/\bThy\b/g,     'Your'],    [/\bthy\b/g,     'your'],
  [/\bThine\b/g,   'Your'],    [/\bthine\b/g,   'your'],
  [/\bThyself\b/g, 'Yourself'],[/\bthyself\b/g, 'yourself'],
  // Irregular verb forms
  [/\bArt\b/g,      'Are'],    [/\bart\b/g,      'are'],
  [/\bHast\b/g,     'Have'],   [/\bhast\b/g,     'have'],
  [/\bDost\b/g,     'Do'],     [/\bdost\b/g,     'do'],
  [/\bWilt\b/g,     'Will'],   [/\bwilt\b/g,     'will'],
  [/\bWast\b/g,     'Were'],   [/\bwast\b/g,     'were'],
  [/\bDidst\b/g,    'Did'],    [/\bdidst\b/g,    'did'],
  [/\bHadst\b/g,    'Had'],    [/\bhadst\b/g,    'had'],
  [/\bShouldst\b/g, 'Should'], [/\bshouldst\b/g, 'should'],
  [/\bWouldst\b/g,  'Would'],  [/\bwouldst\b/g,  'would'],
  [/\bCouldst\b/g,  'Could'],  [/\bcouldst\b/g,  'could'],
  // Before 2026-12-14 none of these had a rule, so the modern register sang
  // "You shalt sprinkle me with hyssop" (Ps 50, every Matins), "you wert my
  // hope" (Ps 60) and "how canst you wrap in swaddling-bands". Each is the
  // second person singular and nothing else, so the bare word converts.
  [/\bShalt\b/g,    'Shall'],  [/\bshalt\b/g,    'shall'],
  [/\bWert\b/g,     'Were'],   [/\bwert\b/g,     'were'],
  [/\bCanst\b/g,    'Can'],    [/\bcanst\b/g,    'can'],
  [/\bMayst\b/g,    'May'],    [/\bmayst\b/g,    'may'],
  [/\bMightst\b/g,  'Might'],  [/\bmightst\b/g,  'might'],
  // The past tense in -dst: "if thou desiredst sacrifice" (Ps 50), "thou
  // liftedst me up" (Ps 60), "whereas thou saidst, Return" (Ps 89). The -est
  // rule above never saw them (they end -dst, not -est), so they rendered
  // "you desiredst". Dropping the -st leaves the past: desired, said, heard.
  // "midst"/"amidst" are the only other English words with this ending, and
  // KJV's "layedst" (Lk 19:21) is the one whose past is spelled otherwise.
  [/\b([A-Za-z]+)dst\b/g, (m, stem) => {
    const lower = m.toLowerCase();
    if (lower === 'midst' || lower === 'amidst') return m;
    if (lower === 'layedst') return m[0] === 'L' ? 'Laid' : 'laid';
    return stem + 'd';
  }],
  // -est verbs requiring -e restoration on the stem
  [/\bGavest\b/g,   'Gave'],   [/\bgavest\b/g,   'gave'],
  [/\bGivest\b/g,   'Give'],   [/\bgivest\b/g,   'give'],
  [/\bHidest\b/g,   'Hide'],   [/\bhidest\b/g,   'hide'],
  [/\bLovest\b/g,   'Love'],   [/\blovest\b/g,   'love'],
  [/\bMakest\b/g,   'Make'],   [/\bmakest\b/g,   'make'],
  [/\bRidest\b/g,   'Ride'],   [/\bridest\b/g,   'ride'],
  [/\bTakest\b/g,   'Take'],   [/\btakest\b/g,   'take'],
  // -est verbs where stripping -est gives the correct stem
  [/\bBeholdest\b/g, 'Behold'],  [/\bbeholdest\b/g, 'behold'],
  [/\bCallest\b/g,   'Call'],    [/\bcallest\b/g,   'call'],
  [/\bCoverest\b/g,  'Cover'],   [/\bcoverest\b/g,  'cover'],
  [/\bDwellest\b/g,  'Dwell'],   [/\bdwellest\b/g,  'dwell'],
  [/\bFillest\b/g,   'Fill'],    [/\bfillest\b/g,   'fill'],
  [/\bHearest\b/g,   'Hear'],    [/\bhearest\b/g,   'hear'],
  [/\bHoldest\b/g,   'Hold'],    [/\bholdest\b/g,   'hold'],
  [/\bKeepest\b/g,   'Keep'],    [/\bkeepest\b/g,   'keep'],
  [/\bKnowest\b/g,   'Know'],    [/\bknowest\b/g,   'know'],
  // Past-tense -est forms (Ps 141 "Thou knewest my paths", "she who gaveth birth")
  [/\bKnewest\b/g,   'Knew'],    [/\bknewest\b/g,   'knew'],
  [/\bGaveth\b/g,    'Gave'],    [/\bgaveth\b/g,    'gave'],
  [/\bLeadest\b/g,   'Lead'],    [/\bleadest\b/g,   'lead'],
  [/\bLettest\b/g,   'Let'],     [/\blettest\b/g,   'let'],
  [/\bOpenest\b/g,   'Open'],    [/\bopenest\b/g,   'open'],
  [/\bRemainest\b/g, 'Remain'],  [/\bremainist\b/g, 'remain'],
  [/\bRenewest\b/g,  'Renew'],   [/\brenewest\b/g,  'renew'],
  [/\bSendest\b/g,   'Send'],    [/\bsendest\b/g,   'send'],
  [/\bSeekest\b/g,   'Seek'],    [/\bseekest\b/g,   'seek'],
  [/\bSeest\b/g,     'See'],     [/\bseest\b/g,     'see'],
  [/\bSpeakest\b/g,  'Speak'],   [/\bspeakest\b/g,  'speak'],
  [/\bTeachest\b/g,  'Teach'],   [/\bteachest\b/g,  'teach'],
  [/\bTurnest\b/g,   'Turn'],    [/\bturnest\b/g,   'turn'],
  [/\bWalkest\b/g,   'Walk'],    [/\bwalkest\b/g,   'walk'],
  [/\bWaterest\b/g,  'Water'],   [/\bwaterest\b/g,  'water'],
  [/\bWeepest\b/g,   'Weep'],    [/\bweepest\b/g,   'weep'],
];

function applyYouYour(text) {
  text = coordinate(text);
  for (const [re, rep] of YOU_YOUR_RULES) text = text.replace(re, rep);
  return text;
}

// Resolve the language register for a request: an explicit ?pronoun=tt|yy query
// param always wins; otherwise fall back to the active parish/overlay's
// `defaultPronoun` rubric; otherwise 'tt' (traditional). Lets a parish default
// to modern "You/Your" across services without appending ?pronoun=yy each time.
function resolvePronoun(q, overlayRubrics) {
  if (q && (q.pronoun === 'tt' || q.pronoun === 'yy')) return q.pronoun;
  const d = overlayRubrics && overlayRubrics.defaultPronoun;
  return (d === 'tt' || d === 'yy') ? d : 'tt';
}

module.exports = { YOU_YOUR_RULES, applyYouYour, resolvePronoun, COORD_VERBS, estToBase, isVerbEst };
