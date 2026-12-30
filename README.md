# The Living Neighborhood

A 3D explorer for Palatine, Rolling Meadows, Arlington Heights and Mount Prospect, Illinois. Fly from the four towns down to a neighborhood, walk or drive its streets, click any house, and step inside the homes for sale.

## Run it

```
npm install
npm run dev        # http://localhost:5173
npm run build      # static site in dist/, works from any folder on any host
npm test
```

There is no server and no paid service. The build is plain files.

## What is real and what isn't

| Real | Generated | Invented |
| --- | --- | --- |
| Streets, rail, parks, water | Colors, windows, doors, roof shapes (brick or siding follows county records) | Listing prices |
| Building outlines, heights and roof shapes; where trees stand and how tall they are (2017) | Tree species, driveways, cars | Beds, baths and sizes of listings |
| Addresses, school, park and station names; lot lines | Which yards have fences, patios, hydrants and power lines | Interiors, descriptions, open houses |
| Home facts and recorded sales on homes that aren't listed | | |

Home facts (size, rooms, year, lot) and past sales are real, from the Cook County Assessor, wherever the record's address matches a house. They are kept apart from the invented listings.

Listings are samples and the site labels them so. They show a street name but no house number, because the homes are not for sale.

## Add a neighborhood

1. Add an entry to `tools/places.json`: id, name, town, centre (longitude, latitude), a short blurb and a sample price range.
2. `pip install -r tools/requirements.txt`
3. `python tools/fetch_overture.py` (once; about 400 MB of temporary data goes to `.cache/`)
4. `python tools/build_data.py region <id>`
5. `python tools/county.py <id>` adds home facts and sales. Always run it after `build_data.py`, which starts the file afresh.
6. `python tools/lidar.py <id>` replaces the trees and roofs with the ones in the government's laser scan (about 70 MB of downloads for each place).
7. `python tools/yards.py <id>` sets fences, hedges, poles and hydrants on the county's lot lines.

## Make it a realtor's site

Edit `public/agent.json`: name, title, brokerage, phone, email, color and the address of a square photo. Set `demo` to `false` to go live.

- While `demo` is true, visitors see "Make it yours", and the contact form shows what would arrive without sending anything.
- The contact form offers to share what the visitor looked at: time on each home, rooms and searches. The box is off until they tick it, and they can read the exact lines first. Nothing is stored. A page around the explorer gets the same lines as `activity` in `nino:contact`, and must ask the visitor in the same way before it sends them.
- With `demo` off, the form posts JSON to the address in `leads`. With `leads` empty, it opens the visitor's email app, addressed to `email`.

To put it inside another site, use a frame: `<iframe src="explore/#winston-park"></iframe>`.

- `#winston-park` or `#palatine` opens a neighborhood or a town. `?home=2#winston-park` opens the third listing. `?find=100 main#downtown-palatine` finds an address.
- On the same domain, or with `?embed`, the title and contact form are left out. Instead the page around it receives `{type: 'nino:contact', home: {place, index, street, price}}` by `postMessage`. `home` is null for a general question, and `index` and `price` are null for a home that isn't listed.

## Search, film and commands

- `public/data/homes.json` lists every sample home for search. `tools/county.py` writes it.
- `?film=<address>&sold=<address>|<address>#winston-park` plays a 26 second film of one home and then pins the nearby sales. The page around it gets `{type: 'nino:film', state}` and a still picture as `{type: 'nino:still', image}`, and can post `{type: 'nino:film-play'}` to replay it.
- The page around it can also post `{type: 'nino:do', id, do, ...}`. `do` is search, next, back, find, place, walk, inside, outside, room or stop. Each gets a `nino:did` answer with the same `id`, and `nino:at` reports where the visitor goes on their own.
- `shared/ask.js` turns typed or spoken words into those commands, inside the page.

## Connect real listings

Each neighborhood file has a `listings` array in the shape of `Listing` in `src/types.ts`. `b` is the index of the building, found by matching the feed's address to `buildings[].n`. Fill in the price, beds, baths, size and photo addresses, and the pins, cards and yard signs follow.

## How it's put together

- `src/main.ts`: what the visitor sees and does
- `src/camera.ts`: one camera for flying, walking and driving
- `src/world/`: the towns, streets, houses, trees, sky and interiors
- `src/world/plan.ts`: where you can walk inside a home, up the stairs and through the doors, read from `public/models/home/walk.json`
- `src/world/rooms.ts`: the rooms a tour stops at. They are all one home, two floors with stairs, and only the rooms near the visitor are kept in memory. One-story listings get the same rooms on one floor, with a wall and closed doors where the stairs were
- `src/streetview.ts`: a plain link to Google Street View for homes people look up. It isn't shown on sample listings, and no Google pictures are copied
- `public/models/`: tree, car, door and room models made for this project (see the README there)
- `tools/`: scripts that turn open map data into `public/data`

## Data and licenses

- Map data: [Overture Maps](https://docs.overturemaps.org/attribution/), including © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors (ODbL) and Microsoft building footprints. Keep the credit line on the page.
- Heights, roofs and trees: USGS 3DEP lidar, Cook County 2017. Lot lines: Cook County parcels, 2021. Addresses: US DOT National Address Database. Both are public domain.
- Home facts and sales: [Cook County Assessor's Office](https://datacatalog.cookcountyil.gov/) open data (parcel sales, improvement characteristics, addresses, parcel universe). Buyer, seller and owner names are never downloaded.
- Ground, brick, lawn and sky photos: [Poly Haven](https://polyhaven.com/license), CC0. `python tools/surfaces.py` prepares them.
- Sun position: [Astronomy Engine](https://github.com/cosinekitty/astronomy) (MIT).
- Font: Overpass (SIL Open Font License).
