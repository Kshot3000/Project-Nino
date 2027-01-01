// The home a realtor finds on their first visit, so every tool has something to show. Names, prices and visitors are invented.
import { newHome } from './logic.js';
const day = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
const photo = (n, name, note, doors, h = 1066) => ({ id: `oak-${n}`, src: `p/oak-${n}.webp`, name, note, w: 1600, h, doors: doors.map(([x, y, to, say]) => ({ x, y, to: `oak-${to}`, say })) });
export const sample = () => newHome({
  id: 'sample', sample: true, address: '14 Example Street', town: '', price: '685000', beds: '4', baths: '3', sqft: '2900', features: 'Garden doors across the living room, Second sitting room with a wood floor, Stone fountain, Large oak over the terrace', open: 'Saturday, 1 to 3 pm', owed: '210000', fee: '5', costs: '2', views: '412', saves: '37', showings: '6', tax: '14200',
  around: { schools: [{ id: 'sa1', name: 'Example Elementary School', town: '', miles: 0.4, on: true }, { id: 'sa2', name: 'Sample Middle School', town: '', miles: 1.1, on: true }, { id: 'sa3', name: 'Example High School', town: '', miles: 1.8, on: true }], trips: [{ id: 'st1', to: 'The train station', mins: 12, how: 'walking' }, { id: 'st2', to: 'Downtown', mins: 48, how: 'transit' }] },
  plan: { live: day(-12), signed: '', close: '', done: ['agree', 'forms', 'lead', 'tidy', 'photos', 'words', 'list'], moved: {}, off: [], own: [{ id: 'sp1', say: 'Bring more flyers', due: day(2) }] },
  photos: [
    photo(1, 'Front', '', [[0.53, 0.5, 2, 'Go inside'], [0.08, 0.58, 5, 'To the big tree']], 1068),
    photo(2, 'Living room', 'Doors open straight onto the lawn', [[0.52, 0.47, 1, 'Out to the front'], [0.9, 0.5, 3, 'Turn around']]),
    photo(3, 'Sitting room', '', [[0.763, 0.47, 4, 'To the bedroom'], [0.18, 0.47, 2, 'To the living room']]),
    photo(4, 'Bedroom', '', [[0.74, 0.47, 3, 'Back to the sitting room'], [0.08, 0.42, 6, 'To the window']]),
    photo(6, 'Reading corner', 'A window onto the garden', [[0.3, 0.72, 4, 'Back to the bedroom']], 1068),
    photo(5, 'Terrace', '', [[0.37, 0.42, 1, 'Back to the front']], 1068),
  ],
  comps: [['8 Example Street', 668000, 5, 2820, 4, 3], ['21 Sample Lane', 712000, 9, 3050, 4, 3], ['3 Sample Lane', 645000, 14, 2700, 4, 2], ['40 Example Street', 699000, 3, 3010, 4, 3], ['12 Placeholder Court', 634000, 19, 2880, 3, 3], ['5 Placeholder Court', 725000, 7, 2950, 4, 4]].map(([address, price, ago, sqft, beds, baths], i) => ({ id: `s${i}`, address, price: String(price), sold: day(-ago * 30).slice(0, 7), sqft: String(sqft), beds: String(beds), baths: String(baths), far: 0, county: false, on: true })),
  visitors: [
    { id: 'v1', at: `${day(-5)}T13:20`, name: 'Sam Ortiz', contact: '(555) 010-0142', agent: false, ok: true, told: false, feel: 'love', liked: ['Living room', 'Terrace'], note: 'The garden doors sold it for me.' },
    { id: 'v2', at: `${day(-5)}T13:45`, name: 'Priya Nair', contact: 'priya@example.com', agent: true, ok: true, told: true, feel: 'maybe', liked: ['Living room'], note: 'Wanted to know how old the roof is.' },
    { id: 'v3', at: `${day(-5)}T14:30`, name: 'Lee Tran', contact: '', agent: false, ok: false, told: false, feel: 'no', liked: ['Terrace'], note: '' },
  ],
  offers: [
    { id: 'o1', from: 'Offer A', price: '702000', credit: '18000', deposit: '5000', close: day(52), pay: 'Loan', approved: true, inspect: true, appraise: true, sell: false },
    { id: 'o2', from: 'Offer B', price: '690000', credit: '', deposit: '20000', close: day(24), pay: 'Cash', approved: false, inspect: true, appraise: false, sell: false },
    { id: 'o3', from: 'Offer C', price: '695000', credit: '4000', deposit: '14000', close: day(40), pay: 'Loan', approved: true, inspect: false, appraise: true, sell: true },
  ],
});
/** Two showings of the example home: one tomorrow, and one that is over and waits for an answer. */
export const sampleVisits = () => [
  { id: 'sv1', home: 'sample', place: '14 Example Street', day: day(1), time: '14:00', mins: 30, name: 'Jo Rivera', contact: '(555) 010-0188', agent: false, note: 'Park on the street. The gate sticks.', feel: '', word: '' },
  { id: 'sv2', home: 'sample', place: '14 Example Street', day: day(-1), time: '11:00', mins: 30, name: 'Alex Chen', contact: 'alex@example.com', agent: true, note: '', feel: '', word: '' },
];
