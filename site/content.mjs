// Words that belong to this area and this realtor. A new realtor replaces this file and settings.json.

/** Cook County recorded sales over 180 days, as published on the live site on December 28, 2026. */
export const market = {
  asOf: 'December 28, 2026', source: 'Cook County recorded sales, 180 days',
  towns: [
    { name: 'Palatine', sales: 371, median: 364000, low: 120000, high: 1325000 },
    { name: 'Rolling Meadows', sales: 108, median: 390000, low: 133000, high: 1375000 },
    { name: 'Mount Prospect', sales: 239, median: 445000, low: 110000, high: 1500000 },
    { name: 'Arlington Heights', sales: 354, median: 475000, low: 125000, high: 1900000 },
  ],
};

export const towns = {
  'palatine': {
    name: 'Palatine', image: 'downtown-palatine-air',
    lead: 'A walkable downtown on the Metra line, with subdivisions around it that each behave like their own market.',
    parts: [
      ['Housing', 'Palatine runs from mid-century neighborhoods like Winston Park, with ranches and split-levels built from 1957, to larger homes in Plum Grove Park Estates and condos near the station.'],
      ['Getting around', 'The Union Pacific Northwest line stops at 137 W. Wood Street, in the middle of downtown.'],
      ['Downtown and parks', 'Restaurants, a brewery, cafes and shops sit within steps of the train. Palatine Streetfest and the Hometown Fest on the Fourth of July bring out the whole village. The Palatine Park District serves 85,000 residents.'],
      ['Schools', 'Most of Palatine feeds into Township High School District 211, the largest high school district in Illinois. Whether an address belongs to Palatine High School or Fremd depends on its exact location, so confirm it with the district.'],
    ],
  },
  'rolling-meadows': {
    name: 'Rolling Meadows', image: 'rolling-meadows-air',
    lead: 'A smaller, neighborly city of just over 24,000 people, close to the job corridors along Routes 53 and 62.',
    parts: [
      ['Housing', 'The city grew around Kimball Hill, the original subdivision it was named for, and its bird-named lanes of ranch homes.'],
      ['Getting around', 'There is no downtown Metra station here to match Palatine’s. Many residents work nearby and drive.'],
      ['Parks', 'Busse Woods and the Ned Brown Forest Preserve are next door, with trails and water. The park district received the Illinois Distinguished Accredited Agency Award in November 2025.'],
      ['Schools', 'Rolling Meadows is served by Township High School District 214, the second-largest high school district in Illinois.'],
    ],
  },
  'arlington-heights': {
    name: 'Arlington Heights', image: 'arlington-heights-air',
    lead: 'The largest of the four towns at roughly 76,000 people, about 25 miles northwest of downtown Chicago.',
    parts: [
      ['Housing', 'The widest range of the four towns, from small condos to large estate homes. Scarsdale Estates is one of its best-known subdivisions.'],
      ['Getting around', 'Two stations on the Union Pacific Northwest line: Arlington Heights and Arlington Park. The downtown station is two blocks from the main shopping and restaurant district.'],
      ['Downtown and parks', 'Restaurants and shops cluster along Northwest Highway in a downtown made for walking, with the Arlington Heights Park District close by.'],
      ['Schools', 'Arlington Heights School District 25 covers elementary and middle school. High school is Township High School District 214.'],
    ],
  },
  'mount-prospect': {
    name: 'Mount Prospect', image: 'mount-prospect-air',
    lead: 'A village of roughly 55,000 built around its train stop, with brick homes on straight, shaded blocks.',
    parts: [
      ['Housing', 'Condos and townhomes near downtown, single-family homes beyond. The Country Club neighborhood wraps around a century-old golf course that is still open.'],
      ['Getting around', 'The Metra station at 13 E. Northwest Highway sits on the Union Pacific Northwest line and is one of its busiest outside Chicago.'],
      ['Parks', 'The park district received a 2026 Illinois Park and Recreation Association award. A new recreation center and pool are under way at Lions Park.'],
      ['Schools', 'Mount Prospect School District 57 serves elementary students. Prospect High School is part of Township High School District 214.'],
    ],
  },
};

/** Keyed by the 3D explorer's neighborhood id. */
export const hoods = {
  'downtown-palatine': { kind: 'Condos, older homes and new townhomes near the train', about: 'The Metra station, Towne Square and the older street grid around them. Restaurants and shops are a walk away.', buy: 'You pay a little more for being able to walk to the train. Station parking fills early on weekdays, so check what parking comes with a condo.', sell: 'Walking distance to the station is your strongest selling point. For a condo, have the association’s documents and any special assessments ready before you list.' },
  'winston-park': { began: '1957', kind: 'Ranches and split-levels on large lots', about: 'North of Palatine Road and west of Route 53. When building began in 1957 it was one of the largest residential projects in Palatine’s history.', buy: 'People choose Winston Park for its lots and its identity as much as for square footage. Newer construction can’t copy either.', sell: 'Price against other Winston Park sales, not the Palatine average. The same floor plan can sell for a different price across town.' },
  'reseda': { began: '1963', kind: 'Colonials, split-levels and ranches, with some condos and townhomes', about: 'West of Hicks Road and south of Dundee Road. Gleich Corp. built the first 271 homes here from 1963, on the former Howell Farm.', buy: 'Narrow, oak-lined streets in District 15, with Lincoln and Virginia Lake elementary schools, Sundling Junior High and Palatine High School.', sell: 'Reseda has its own mix of floor plans. Compare your home with recent sales on these streets first.' },
  'dawngate': { kind: 'Established single-family homes', about: 'Larger homes around Dawngate Lane, a step up in price and closer to Palatine’s ceiling.', buy: 'Prices sit well above Palatine’s average, so a citywide number tells you little here.', sell: 'Few homes come up at once. A good comparison often means looking at the floor plan as well as the street.' },
  'plum-grove-estates': { began: '1954', kind: 'Single-family homes, 1,728 to 4,517 square feet', about: 'North of Algonquin Road and west of Frontage Road, built between 1954 and 1990, with a clubhouse, lake park, pool and tennis courts. Plum Grove Park Estates, built from 1961 to 1988, is next door.', buy: 'Budget for association fees, typically $19 to $83 a month depending on the section, and property taxes that average around $10,650 a year.', sell: 'The clubhouse, pool and courts matter to buyers. Show them alongside the house.' },
  'rolling-meadows': { kind: 'Ranch homes on bird-named lanes', about: 'The original streets of Rolling Meadows, north of Kirchoff Road, around Kimball Hill.', buy: 'Often a lower price than Palatine for similar space. Decide how much a walk to the train matters to you.', sell: 'Buyers here usually look in Palatine too. Price with both markets in mind.' },
  'arlington-heights': { kind: 'Classic homes and condos near downtown', about: 'Restaurants, the Metra station and older homes within a short walk of each other.', buy: 'Homes near the station move between very different price points from one block to the next. Compare by block.', sell: 'Buyers pay for the walk to downtown. Lead with it.' },
  'mount-prospect': { kind: 'Brick homes on straight, shaded blocks', about: 'Streets beside the Mount Prospect station, with newer condos and shops downtown.', buy: 'Condos and houses here follow different prices. Look at sales for the kind of home you want.', sell: 'New building downtown has brought more buyers who want the train. Make the walking time clear.' },
};

export const buy = {
  title: 'Buy a home here', lead: 'Eight steps, from working out your budget to getting the keys. {first} goes through all of them with you.',
  steps: [
    ['Start with a real budget', 'Before the first showing, go through your budget, the monthly payment you are comfortable with and the financing steps to take first. {first} works with buyers who are pre-approved, so you can act when the right home appears.'],
    ['Count the whole monthly cost', 'Property taxes are significant here, and winters mean heating bills. Look at taxes, insurance, heating and any association fees as well as the loan.'],
    ['Pick the right neighborhood', 'Palatine and Rolling Meadows share a border and feel different day to day. Walk the streets in 3D first, then visit the ones you like.'],
    ['Judge each home by its own subdivision', 'For every home you are serious about, {first} compares recent sales in the same subdivision. A citywide average can mislead you in either direction.'],
    ['Tour in the right order', 'Good homes go quickly. {first} plans showings so you see the strongest ones first and are ready to move.'],
    ['Write a careful offer', 'Know what happens if the appraisal comes in low, and which contingencies you can give up safely, before you sign.'],
    ['Inspect and negotiate', 'Go through the inspection report together. Some findings are worth negotiating, others are normal for a house that age.'],
    ['Close', '{first} works with your lender and the title company so nothing surprises you at the table.'],
  ],
  faq: [['How much do I need for a down payment?', 'It depends on the loan program. {first} can go through realistic options for your situation before you start touring.'], ['Is it still competitive for buyers?', 'It depends on the subdivision and the price. Look at the recorded sales for the streets you want, then ask what is on the market there now.']],
};
export const sell = {
  title: 'Sell your home', lead: 'What counts is what you keep after closing. Here is how {first} gets a home ready, priced and sold.',
  steps: [
    ['Aim at what you keep', 'Most sellers watch the offer price. {first} works toward net proceeds, which also depend on preparation, inspection and negotiation.'],
    ['Find your real position', 'Palatine’s average mixes condos with large houses. Your home is compared with closed sales in your subdivision and similar floor plans.'],
    ['Fix what pays you back', 'Every repair gets one test: does a dollar spent bring back more than a dollar, or prevent a fight after inspection?'],
    ['Price it right the first time', 'An overpriced home gets fewer showings and sits, and that usually lowers the final price.'],
    ['Show it at its best', 'Buyers here look for move-in-ready homes. Good photos, video and a 3D view of the street help them picture living there.'],
    ['Launch in your strongest week', 'The walkthrough, contractors and photos are scheduled so the home goes live when it is ready.'],
    ['Listen to buyers', '{first} follows feedback from every showing and adjusts early, so a price cut isn’t the only tool.'],
    ['Compare offers fully', 'Financing, contingencies and timing can matter as much as the price at the top.'],
    ['Negotiate', 'Every counteroffer is measured by what you will keep.'],
    ['Close', 'Financing, inspection and repairs are managed through to the closing table.'],
  ],
  faq: [['Should I update before listing or sell as is?', 'It depends on the update and on who is likely to buy. {first} looks at it house by house.'], ['Is it a good time to sell?', 'A good market won’t rescue an overpriced home. Start with what has closed near you recently.']],
};

/** The plan on a seller's own page. */
export const pitch = [
  ['Walk through together', '{first} sees your home in person, notes what county records miss and settles the price with you.'],
  ['Fix only what pays you back', 'You get a short list. Each item has to bring back more than it costs, or prevent a fight after inspection.'],
  ['Show it at its best', 'Photos, video and drone, plus your street in 3D, so buyers can explore the block before they visit.'],
  ['Launch in your strongest week', 'The work and the photos are scheduled so your home goes live ready, not half finished.'],
  ['Listen and adjust early', '{first} follows up after showings and tells you what buyers said.'],
  ['Negotiate for what you keep', 'Offers are compared on price, financing, contingencies and timing, through to closing.'],
];

export const faq = [
  ['Prices', [
    ['Why do Zillow, Redfin and other sites give different prices for the same home?', 'Each one runs its own model on broad regional data. They can’t see a floor plan premium, a corner lot or the work done inside. Recorded sales in the same subdivision tell you more.'],
    ['What is a recorded sale price?', 'It is what a buyer actually paid, taken from Cook County records after closing. A list price is only what the seller is asking.'],
    ['How recent is the county data?', 'Records run a few weeks to a few months behind the closing. Some sales between family members can still be included.'],
    ['Is county data the same as MLS data?', 'No. County records show completed sales. The MLS also has active and pending listings, entered by agents, so the two can show different numbers for the same months.'],
    ['Why does my condo’s online estimate feel wrong?', 'Estimates compare bedrooms, bathrooms and size. They usually miss association fees, parking, floor and special assessments, and each of those changes what a buyer will pay.'],
  ]],
  ['Buying', [
    ['Do I need pre-approval before I start looking?', 'Yes, in practice. Sellers take pre-approval as a sign that you are ready, and an offer without it is often set aside. It also tells you your real price range.'],
    ['Is Rolling Meadows a real alternative to Palatine?', 'For many buyers, yes. The towns are next to each other but differ in floor plans, lot sizes and access to the train. Compare streets, not town averages.'],
    ['Condo near the station or farther out?', 'Near the station you can walk to the train and downtown, but parking is tighter. Farther out, prices are usually lower and parking is easier.'],
    ['What if the appraisal comes in below my offer?', 'You don’t automatically have to pay the difference. The standard suburban contract in Illinois ties the appraisal to the financing contingency, which can let you renegotiate or end the deal. The contract wording decides, so read it with your agent and attorney.'],
    ['Should I ask the listing agent questions at an open house?', 'You can, but that agent represents the seller. Ask your own agent to look up recorded sales on the street before a second visit.'],
    ['Do all Palatine homes feed into the same schools?', 'No. Elementary and middle school assignments come from District 15 and high school from District 211. Homes close together can have different high schools, so confirm each address with the districts.'],
  ]],
  ['Selling', [
    ['What do I have to disclose about special assessments on a condo?', 'Illinois requires sellers to disclose pending and approved special assessments before closing. Buyers will also read the reserve fund and meeting minutes, so have them ready before you list.'],
    ['Can I challenge a low appraisal?', 'Yes, the number isn’t always final. You can lower the price, share the gap with the buyer or ask for a review with better comparable sales.'],
    ['Can I list an inherited home before probate is finished?', 'A home generally can’t transfer to a buyer until the estate has authority to sell. Find out where the estate stands before you set a date, because taxes, insurance and utilities keep running.'],
    ['Can I sell and buy at the same time?', 'Yes, with planning. The right order depends on your equity, how flexible your dates are and what is available to buy.'],
  ]],
];

const G = 'Google', P = 'plumgroverealestate.com';
export const stories = [
  ['Todd Dunham', 'Repeat client', 'Michael has helped me buy three homes and sell two over the last 10 years. I would definitely recommend Michael if you want an agent that has strong attention to detail, provides valuable insight and negotiates with the best of them.', G],
  ['Elizabeth Baker', 'Buyer', 'I can’t recommend Michael enough! From the first time my family met him, he made us feel like more than just clients and he truly cared about helping us find the right home for our family. He was patient, honest, knowledgeable, and always willing to answer our questions.', G],
  ['Bart', 'Seller', 'Michael was essential in the sale of our home, did a fantastic job start to finish! His listing was stellar, we’ve yet to see a listing with the features of video walkthrough, a drone, and virtual tour on top of the photos.', P],
  ['Carmen Salerno', 'Buyer and seller', 'Michael Mandile is a fantastic realtor with extensive knowledge of Palatine, the Northwest suburbs, and the greater Chicagoland market. He’s friendly, professional, and always responsive, making the entire process smooth and stress-free.', G],
  ['Robert K', 'Buyer', 'We had the BEST experience working with Michael. After disappointing attempts working with other brokers, we had all but given up on finding a place for a move-in date only three weeks away.', P],
  ['Luca', 'Seller', 'Michael was truly remarkable! Informative, friendly and consistent throughout the whole process of selling our home! Always professional but also always friendly and positive.', P],
  ['Dan Marabella', 'Buyer', 'Michael is an amazing realtor who has been an invaluable asset throughout our real estate journey. He expertly guided us through the purchase of our home in Barrington and has also assisted us with securing both rental and office space.', G],
  ['Jane', 'Buyer', 'We recently purchased our first home w/ Michael & he was truly amazing! Very professional, made things happen as swift as he could even in tough situations.', P],
];

/** Used until site/tools/import.mjs has brought over the full articles. */
export const articles = [
  ['2026-12-28', 'Buying a Home in Palatine in 2027: Recorded Sales Alongside Current Listings', 'buying-a-home-in-palatine-in-2027-how-to-use-recorded-sales-alongside-current-li'],
  ['2026-09-08', 'Investment Properties in Palatine and the Surrounding Suburbs', 'investment-properties-palatine-surrounding-suburbs'],
  ['2026-08-20', 'What the Under-$300K Palatine Market Actually Looks Like for Investors', 'michael-mandiles-guide-to-investor-and-fix'],
  ['2026-08-18', 'A Step-by-Step Home Buying Guide for Palatine and Rolling Meadows', 'michael-mandiles-step-by-step-home-buying'],
  ['2026-08-16', 'Mount Prospect vs. Arlington Heights for Move-Up Buyers', 'mount-prospect-vs-arlington-heights-what-the'],
  ['2026-08-16', 'Your Questions About Working With a Palatine Realtor, Answered', 'your-questions-about-working-with-a-palatine-realtor-answered'],
];
