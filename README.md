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
| Streets, rail, parks, water | Colors, windows, doors, roof shapes | Listing prices |
| Building outlines and heights | Trees, driveways, cars, yard details | Beds, baths and sizes of listings |
| Addresses, school, park and station names | | Interiors |

Listings are samples and the site labels them so. They show a street name but no house number, because the homes are not for sale.

## Add a neighborhood

1. Add an entry to `tools/places.json`: id, name, town, centre (longitude, latitude), a short blurb and a sample price range.
2. `pip install -r tools/requirements.txt`
3. `python tools/fetch_overture.py` (once; about 400 MB of temporary data goes to `.cache/`)
4. `python tools/build_data.py region <id>`

## Connect real listings

Each neighborhood file has a `listings` array in the shape of `Listing` in `src/types.ts`. `b` is the index of the building, found by matching the feed's address to `buildings[].n`. Fill in the price, beds, baths, size and photo addresses, and the pins, cards and yard signs follow.

## How it's put together

- `src/main.ts`: what the visitor sees and does
- `src/camera.ts`: one camera for flying, walking and driving
- `src/world/`: the towns, streets, houses, trees, sky and interiors
- `public/models/`: tree models made for this project (see the README there)
- `tools/`: scripts that turn open map data into `public/data`

## Data and licenses

- Map data: [Overture Maps](https://docs.overturemaps.org/attribution/), including © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors (ODbL) and Microsoft building footprints. Keep the credit line on the page.
- Heights: USGS lidar. Addresses: US DOT National Address Database. Both are public domain.
- Font: Overpass (SIL Open Font License).
