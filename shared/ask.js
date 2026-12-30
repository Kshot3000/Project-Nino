// Turns a spoken or typed request into a command. Plain JavaScript, no dependencies, shared by the voice guide and the 3D explorer.
//   read('3 bedrooms under 450 in Winston Park near the train', places)
//     -> { do: 'search', where: 'winston-park', max: 450000, beds: 3, near: 'train' }
// places is a list of [id, name] for every neighborhood and town. Filter names: where, min, max, beds, baths, sqft, type, near.

const ONES = { zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19 };
const TENS = { twenty: 20, thirty: 30, forty: 40, fourty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 }, SCALE = { hundred: 100, thousand: 1e3, k: 1e3, grand: 1e3, million: 1e6, mil: 1e6, m: 1e6 };
const SUFFIX = 'street|st|drive|dr|lane|ln|court|ct|road|rd|avenue|ave|av|place|pl|circle|cir|boulevard|blvd|parkway|pkwy|terrace|ter|trail|way';

/** Spoken numbers to digits: "four hundred fifty thousand" -> 450000, "one point two million" -> 1200000, "$450k" -> 450000. */
export function digits(text) {
  const src = text.toLowerCase().replace(/[’‘]/g, "'").replace(/(\d),(?=\d{3}\b)/g, '$1').replace(/\$\s*/g, '').replace(/half a million/g, '500000').replace(/(\d)\s*(k|m|mil)\b/g, '$1 $2').replace(/\b(\w+)-(\w+)\b/g, (m, a, b) => (a in TENS || a in ONES || b.startsWith('b') || /^\d+$/.test(a) ? `${a} ${b}` : m));
  const w = src.match(/\d+(?:\.\d+)?|[a-z][a-z']*|[^\sa-z\d]/g) ?? [], out = []; const val = (t) => (t == null ? null : /^\d/.test(t) ? +t : ONES[t] ?? TENS[t] ?? null);
  for (let i = 0; i < w.length; i++) {
    if (w[i] === 'one' && /^(next|this|that|the|another|last|previous|which|first)$/.test(w[i - 1] ?? '') && !(w[i + 1] in SCALE) && !/^(bed|bath|point)/.test(w[i + 1] ?? '')) { out.push('one'); continue; }
    let v = val(w[i]); if (v == null) { if ((w[i] === 'a' || w[i] === 'an') && w[i + 1] in SCALE && w[i + 1].length > 2) v = 1; else { out.push(w[i]); continue; } }
    let total = 0, part = v, spoken = !/^\d/.test(w[i]);
    for (;;) {
      const n = w[i + 1];
      if (n === 'point' && val(w[i + 2]) != null) { part = +`${part}.${val(w[i + 2])}`; i += 2; }
      else if (n === 'and' && w[i + 2] === 'a' && w[i + 3] === 'half') { part += 0.5; i += 3; if (w[i + 1] in SCALE) { part *= SCALE[w[++i]]; } }
      else if (n in SCALE) { const s = SCALE[n]; if (s === 100) part *= 100; else { total += part * s; part = 0; } i++; }
      else if (n === 'and' && (total || part >= 100) && spoken && val(w[i + 2]) != null && val(w[i + 2]) < 100) i++;
      else if (val(n) != null && !/^\d/.test(n) && spoken && ((part % 100 === 0 && (part || total)) || (part >= 20 && part % 10 === 0 && val(n) < 10))) { part += val(n); i++; }
      // "four fifty" is how people say 450
      else if (spoken && part > 0 && part < 10 && n in TENS && !total) { part = part * 100 + TENS[n]; i++; }
      else if (/^\d+$/.test(n ?? '') && total && +n < 1000 && !part) { part = +n; i++; }
      else break;
    }
    out.push(String(+(total + part).toFixed(2)));
  }
  return out.join(' ').replace(/ ([.,?!'])/g, '$1').trim();
}

const gap = (a, b) => { let p = Array.from({ length: b.length + 1 }, (_, i) => i); for (let i = 1; i <= a.length; i++) { const q = [i]; for (let j = 1; j <= b.length; j++) q[j] = Math.min(p[j] + 1, q[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); p = q; } return p[b.length]; };

/** Finds a neighborhood or town, forgiving what speech recognition mishears ("dawn gate", "receda", "Palestine"). */
export function placeIn(text, places) {
  const w = text.toLowerCase().replace(/\bmt\.? /g, 'mount ').replace(/[^a-z ]/g, ' ').split(/\s+/).filter(Boolean); let best = null;
  for (const [id, name] of places) {
    const full = name.toLowerCase().split(' '), names = [full]; if (full.length > 2) names.push(full.slice(1), full.slice(0, 2));
    for (const n of names) {
      if (n.length === 1 && n !== full) continue; const goal = n.join(''), slack = goal.length >= 7 ? 2 : goal.length >= 5 ? 1 : 0;
      for (let size = Math.max(1, n.length - 1); size <= n.length + 1; size++) for (let i = 0; i + size <= w.length; i++) {
        const s = w.slice(i, i + size).join(''); if (Math.abs(s.length - goal.length) > slack || s[0] !== goal[0]) continue; const d = gap(s, goal); if (d > slack) continue;
        const score = goal.length * 2 - d * 3 - (n === full ? 0 : 1); if (!best || score > best.score) best = { id, name, score, words: w.slice(i, i + size) };
      }
    }
  }
  return best && { id: best.id, name: best.name, words: best.words };
}

const ROOMS = [['entry', /\b(entry( ?way)?|entrance|foyer|front hall(way)?)\b/], ['kitchen', /\bkitchen\b/], ['living', /\b(living|family|front) room\b/], ['dining', /\bdining( room)?\b/], ['bathroom', /\b(bathroom|bath|shower)\b/], ['bedroom', /\b(bedroom|master|primary)\b/]];
const NOT_STREET = /^(k|thousand|million|beds?|bedrooms?|baths?|bathrooms?|br|ba|sq|square|ft|feet|foot|dollars?|or|to|and|in|near|with|homes?|houses?|at|for|by|on|a|an|the|more|plus|years?|percent|down|min|minutes?|miles?|stories|story|car|room|rooms|under|over|max|condos?|townhomes?|townhouses?|places?|of|per|please|is|new|only|ones?|results?|cheapest|sales?|sold)$/;

/** @returns {{do: string, [key: string]: any}} do is 'unknown' when nothing fits */
export function read(said, places = []) {
  const text = digits(said).replace(/\s+/g, ' '), has = (re) => re.test(text), out = {};
  if (!text) return { do: 'unknown', text };

  // An address: a house number, then a street
  const street = text.replace(/\b(\d{1,2}) (\d{2})(?= (?:north|south|east|west|n|s|e|w)\b)/g, '$1$2').match(new RegExp(`\\b(\\d{1,5}) ((?:(?:north|south|east|west|[nsew])\\.? )?[a-z][a-z' ]*?(?: (?:${SUFFIX})\\b)?)(?= (?:sell|sold|worth|go|cost|in|for|please|last)\\b|[.,?!]|$)`));
  const first = street?.[2].split(' ')[0].replace('.', ''), addressed = street && !NOT_STREET.test(first) && !/^\d/.test(first) && (+street[1] >= 10 || new RegExp(`\\b(${SUFFIX})$`).test(street[2])) ? `${street[1]} ${street[2].replace(/\./g, '')}` : null;
  const place = placeIn(addressed ? text.replace(street[0], ' ') : text, places);

  // ---- Filters
  if (!addressed) {
    const near = has(/\b(near|close to|by|walk(ing distance)?( to)?|next to)\b[^.]*\b(train|metra|station)\b|\b(train|metra)\b[^.]*\b(near|nearby|close|walk)/); if (near) out.near = 'train';
    const num = '(\\d+(?:\\.\\d+)?)', get = (re) => { const m = text.match(re); return m ? +m[1] : 0; };
    const beds = get(new RegExp(`${num}\\+?(?: or more| plus| or better)? ?(?:br|beds?|bedrooms?|bdrms?)\\b`)), baths = get(new RegExp(`${num}\\+?(?: or more| plus| or better)? ?(?:ba|baths?|bathrooms?)\\b`)); if (beds) out.beds = Math.floor(beds); if (baths) out.baths = baths;
    const sqft = get(new RegExp(`${num}\\+? ?(?:sq|square)\\b`)); if (sqft) out.sqft = sqft;
    const rest = text.replace(new RegExp(`${num}\\+?(?: or more| plus| or better)? ?(?:br|beds?|bedrooms?|bdrms?|ba|baths?|bathrooms?|(?:sq|square)[a-z. ]*(?:feet|foot|ft)?|years?|percent|%|minutes?|miles?)\\b`, 'g'), ' '), price = (n) => (n < 20 && has(/million/) ? n * 1e6 : n < 2000 ? n * 1000 : n);
    let m;
    if ((m = rest.match(new RegExp(`\\b(?:between|from) ${num} (?:and|to) ${num}`)) ?? rest.match(new RegExp(`${num} to ${num}`)))) { out.min = price(+m[1]); out.max = price(+m[2]); if (out.min > out.max) [out.min, out.max] = [out.max, out.min]; }
    else {
      if ((m = rest.match(new RegExp(`\\b(?:under|below|less than|up to|max(?:imum)?(?: of)?|no more than|at most|within|cheaper than|budget(?: is| of)?(?: about| around)?|spend(?: up to| about| around)?|afford(?: up to| about| around)?) ?${num}`)) ?? rest.match(new RegExp(`${num} (?:or less|or under|max|tops)\\b`)))) out.max = price(+m[1]);
      if ((m = rest.match(new RegExp(`\\b(?:over|above|more than|at least|starting at|min(?:imum)?(?: of)?) ${num}`)) ?? rest.match(new RegExp(`${num} (?:or more|and up|plus)\\b`)))) out.min = price(+m[1]);
      if (out.min < 50000) delete out.min; if (out.max < 20000) delete out.max;
      if (!out.min && !out.max && (m = rest.match(new RegExp(`\\b(?:around|about|roughly) ${num}`))) && +m[1] >= 50) { out.min = Math.round(price(+m[1]) * 0.9); out.max = Math.round(price(+m[1]) * 1.1); }
    }
    if (has(/\b(condos?|apartments?)\b/)) out.type = 'Condo'; else if (has(/\btown ?(homes?|houses?)\b/)) out.type = 'Townhome';
    if (has(/\b(cheapest|least expensive|lowest price|most affordable)\b/)) out.sort = 'price'; else if (has(/\b(most expensive|priciest|highest price|nicest)\b/)) out.sort = '-price'; else if (has(/\b(biggest|largest|most space)\b/)) out.sort = '-sqft'; else if (has(/\b(smallest)\b/)) out.sort = 'sqft';
  }
  const filters = Object.keys(out).length; if (place) out.where = place.id; const say = (name, more = {}) => ({ do: name, ...(place ? { where: place.id } : {}), ...more, text });

  // ---- Things that come first whatever else is said
  if (has(/\b(safe|safest|safety|crime|dangerous|bad (area|neighborhood)|sketchy|ghetto)\b/) || has(/\b(what kind|type|sort) of people\b|\bwho lives\b|\b(ethnic|ethnicity|race|racial|religio\w*|christian|catholic|jewish|muslim|hindu|black|white|hispanic|latino|asian|immigrants?|gay|minorit\w+|demographics?)\b(?! (kitchen|cabinet|house|brick|trim|walls?))|\b(families|kids|children|singles|retirees|old people|young people) (like us|live|around)\b|\b(good|nice|right) (area|neighborhood) for (families|kids|a family)\b/)) return say('fairhousing');
  if (has(/\bschools?\b/)) return say('schools');
  if (has(/^(ok |okay |hey |hi |hello )*(stop|pause|wait|hold on|quiet|be quiet|shut up|enough|cancel)\b/)) return say('stop');
  if (has(/\b(start over|reset|clear (it|that|the search|filters)|new search)\b/)) return say('reset');
  if (has(/\b(say that again|repeat|what did you say|come again|pardon)\b/)) return say('repeat');
  if (has(/^(what can you do|help|what can i (ask|say)|how does this work|how do you work|options)/) || has(/\bwhat (else )?can (you|i) (do|ask|say)\b/)) return say('help');
  if (has(/\b(are you (a |an )?(human|real|person|robot|bot|ai|michael)|who are you|am i talking to|what are you)\b/)) return say('who');
  if (has(/^(thanks|thank you|great|cool|awesome|perfect|nice|ok|okay|got it|bye|goodbye)\b[\s\w]{0,14}$/)) return say('thanks');
  if (has(/^(hi|hello|hey|good (morning|afternoon|evening)|yo)( there| guide)?[!.,]?$/)) return say('hello');

  // ---- A particular address
  if (addressed) return { do: has(/\b(sold|sell|sale|sales|paid|pay|worth|price|cost|value|history)\b/) ? 'sold' : has(/\b(tell|about|built|big|size|bedrooms|facts)\b/) ? 'facts' : 'find', address: addressed, text };

  // ---- Reaching the realtor, and the seller's side
  if (has(/\b(call|text|email|e-mail|message|contact|reach|talk to|speak (to|with)|phone|(his|her|their|your|phone) number|get in touch|schedule|book (a|an|it|this)( (tour|showing|visit|time|appointment))|set up|appointment|showing|tour (it|this|that) in person)\b/) && !has(/\b(virtual|3d)\b/)) return say('contact');
  if (!has(/\b(when|time|how long|why|should|how do)\b/) && has(/\b(my|our) (home|house|place|condo|property|townhome)\b/) && has(/\b(worth|value|sell|price|get for|estimate|list)\b/)) return say('worth');
  if (!has(/\b(when|time|how long|why|should)\b/) && has(/\b(sell(ing)?|list(ing)?) (a|my|our) (home|house|place|condo)\b|\bwhat if i sell\b/)) return say('sell');
  if (has(/\b(mortgage|per month|a month|monthly)\b/) || has(/(?<!down )\bpayments?\b/)) { const m = text.match(/\b(\d{3,8})\b/), d = text.match(/(\d{1,2}(?:\.\d+)?) ?(?:%|percent) down/), r = text.match(/(?:at|rate(?: of)?) (\d{1,2}(?:\.\d+)?) ?(?:%|percent)/); return say('payment', { ...(m ? { price: +m[1] < 2000 ? +m[1] * 1000 : +m[1] } : {}), ...(d ? { down: +d[1] } : {}), ...(r ? { rate: +r[1] } : {}) }); }

  // ---- Moving about
  const room = ROOMS.find(([, re]) => has(re)), show = has(/\b(show|see|go|take|walk|fly|look|open|move|bring|view|visit|enter|head|back to)\b/);
  if (has(/\b(outside|step out|leave the house|exit|front yard|curb)\b/)) return say('outside');
  if (has(/\b(next|another|skip|different) ?(one|home|house|listing|please)?$/) || /^(next|another)\b/.test(text) || has(/\bnext (one|1|home|house|listing)\b/)) return say('next');
  if (has(/\b(previous|last one|go back|back one|the one before)\b/) || text === 'back') return say('back');
  if (room && !out.beds && !out.baths && !out.max && (show || text.split(' ').length <= 3)) return say('room', { room: room[0] });
  if (has(/\b(inside|step in|go in|come in|interior|indoors|see the rooms)\b/)) return say('inside');
  if (!filters && has(/\b(walk|stroll|drive)\b/)) return say('walk');

  // ---- Questions about this home, sales and prices
  if (has(/\b(saved|favou?rites?)\b/)) return say('saved');
  if (has(/\b(save|remember|keep|heart) (it|this|that|this one|that one|this (home|house))\b/)) return say('save');
  if (has(/\b(how much|price|cost|asking)\b/) && has(/\b(this|that|it)\b/) && !place && !filters) return say('about', { ask: 'price' });
  if (!place && !filters && has(/\b(this|that|it|the) ?(home|house|one|place)?\b/) && has(/\b(tell me|about|describe|how (big|many|old|far)|built|square|size|bedrooms|bathrooms|details|features|garage|yard|train|park)\b/)) return say('about', { ask: has(/\btrain|metra|far|park|station\b/) ? 'near' : has(/\bold|built\b/) ? 'year' : 'all' });
  if (!out.beds && !has(/^(why|should|can|could|when|do i|does|if)\b|\b(zillow|redfin|estimates?|overpriced|appraisal)\b/) && has(/\b(average|median|typical|middle|going rate|market|prices?|going for|selling for|go for|sell for|how much (do|are|is|does)|cost|appreciat\w+|trend\w*)\b/) && (place || has(/\b(market|average|median|typical|prices|homes|houses|here|area)\b/)) && !has(/\b(show|find|cheapest)\b/) && !out.max && !out.min && !out.sort) return say('market');
  if (has(/\b(recently sold|recent sales|what('s| has| have)? sold|sold (in|near|around|lately|recently)|latest sales|last sales?)\b/)) return say('recent');
  if (place && !filters && !has(/^(and |but |ok |okay )*(what|how) about\b/) && has(/\b(tell me|about|what('s| is) (it|.*) like|describe|know|learn|info\w*)\b/)) return say('place', { tell: true });
  if (has(/\b(compare|difference|versus|vs)\b/)) return say('market');

  // ---- Searching
  const noun = has(/\b(homes?|houses?|listings?|condos?|town ?homes?|places? (to|for)|for sale|available|something|anything|(?<!good )buy|search|find me|looking for)\b/), more = /^(and|but|what about|how about|with|only|just|now|make (it|that)|ok(ay)?|also|in|under|over|near|close)\b/.test(text) || has(/\b(instead|too)$/);
  if (has(/\b(cheaper|less expensive|lower price|something smaller|bigger|larger|more (space|bedrooms|room))\b/) && !filters) return { ...say('search'), more: true, shift: has(/cheaper|less|lower/) ? 'cheaper' : has(/smaller/) ? 'smaller' : has(/bedrooms/) ? 'beds' : 'bigger' };
  if (filters || (place && noun) || (noun && has(/\b(show|see|find|search|look\w*|want|need|any|what|all|have|list|browse|buy)\b/) && !has(/\b(why|when|should|can i|do i|does|how|steps?|process|difference|insurance|inspection|closing|offer|loan|taxes)\b/))) return { do: 'search', ...out, ...(more && !(place && filters > 1) ? { more: true } : {}), text };
  if (place && (show || text.split(' ').length <= 5)) return more ? { do: 'search', ...out, more: true, text } : say('place');
  return say('unknown');
}
