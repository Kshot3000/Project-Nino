# The showcase site

Real photographs only. `npm run studio` builds it into `dist-studio/`, which is published at `/new/`. The earlier design is in `studio/` (`npm run studio:town`).

- **Add a city:** unzip a street-walk folder, look through every photo for people and license plates, then run `python3 -I show/tools/add-streets.py <folder> [id…]`. It fills `public/streets/<id>/` and `cities.json`; the globe, city list and credits follow by themselves.
- **Add a home:** put a 360° photo per room in `public/pano/` (`name.webp` 4096×2048 and `name-s.webp` 2048×1024) and flat photos in `public/p/`, then describe it in `homes.json`. `look` is where a visitor faces first (0–1 around, degrees up, degrees of view); `doors` lead to other rooms.
- **Pictures:** `photos.json` lists the sources (Poly Haven, CC0). Street photos are CC BY-SA 4.0 and their credit must stay beside them, see `public/streets/LICENSE.txt`.
- **The guided tour:** `tour` in `homes.json` lists its stops as room, direction (0–1 around), degrees up, and the line that is shown and read aloud. Say only what the picture shows.
- Saved homes stay in the visitor's browser, and the rooms they opened stay in the tab. A visit request shows them only if the visitor ticks the box.
- **Share cards:** `public/share/` holds the picture shown when a page is texted or posted. Redraw them with `node show/tools/share-cards.cjs <address of street.html>` after changing a home, the headline or the cities. The street card needs that address.
- Homes, prices and facts are examples. Visit forms send nothing.

## The realtor tools (`desk.html`)

A realtor adds a home once, and every tool works from it. `src/desk/` holds the code:

| File | What it does |
| --- | --- |
| `logic.js` | Listing words, the fair housing check, offers, follow-ups, seller update. No page code, tested by `tests/desk.test.mjs` |
| `flat-walk.js` | The walk-through made from ordinary photos. It must stay free of imports, because `share.js` puts it as text inside the file a realtor sends out |
| `share.js`, `page.js` | Writes one home as a single HTML file that needs no server. `homeParts()` gives the same page in parts to `src/home.js`, which shows it behind a home's own link (`h/?…`) |
| `buyer.js` | The monthly cost and the visit request on that page. Free of imports, like `flat-walk.js`. It never shows a rate or down payment of our own: advertising loan terms brings legal duties (Regulation Z, 1026.24), so the buyer types theirs |
| `cards.js` | Draws the square post, the story and the flyer |
| `price.js` | The price report. Finds similar sales in the main site's county records (`../data/records.json`, there only when both sites are published together) or uses sales the realtor types in |
| `people.js` | The follow-up list across every home. Open house visitors live on their home; people added by hand are kept apart, so they never count as open house visitors |
| `visits.js`, `times.js` | Showings across every home. `times.js` works out days, clashes, messages and calendar files (RFC 5545), and has no page code. What people said after a showing goes into the seller’s update, without names |
| `touch.js`, `light.js` | Photo touch-ups with before and after. They change light, color and angle only, never what is in the photo. The first photo is kept next to the new one under the same id plus `-was` |
| `plan.js`, `steps.js` | The plan from listing to closing. `steps.js` holds the steps and how each date is worked out. The days are common starting points that the realtor changes to match the contract |
| `net.js` | The seller's net sheet. `sheet()` in `logic.js` is the one place that works out what a seller keeps, so offers, the net sheet and the presentation agree |
| `stage.js`, `stage-scene.js`, `stage-math.js` | Virtual staging. The editor, the three.js drawing (loaded only when it is opened) and the arithmetic. The staged picture is kept beside the real photo under the same id plus `-staged`, always says “Virtually staged”, and buyers can switch to the real room. Posts and flyers use the real photo. Furniture files in `public/furniture` are CC0 models from Poly Haven, made smaller with gltf-transform; the sofa, bed, rug and lamp are made in code |
| `account.js`, `cloud.js`, `sync.js`, `merge.js`, `public.js` | Accounts, off until `cloud.json` has an address: signing in, keeping devices the same, and what a home's own page may show. See [supabase/README.md](../supabase/README.md) |
| `nearby.js`, `around.js` | Schools and trips for the buyer's page. A tap sends the address to OpenStreetMap and the location to the government's public school list (NCES). Schools show names and distances, never ratings, because of fair housing rules. Trip times open in Google Maps, which needs no key |
| `times.js` `readAsk` | Reads a buyer's pasted message (from the button on a home's page, or in their own words) into a showing to check |
| `install.js`, `../../sw.js` | The tools on a home screen and with no signal. Apple browsers delete saved data after seven days of browsing without a tap on the page, so realtors there get a warning and a copy to save |
| `reel.js` | A tall video for Reels and TikTok: the photos in motion, drawn on a canvas and recorded by the browser as it plays (H.264 where the browser has it). Staged rooms are labeled |
| `listing.js` | Reads a pasted listing (MLS, website or email) into the home's facts and description. The realtor ticks what to use |
| `store.js` | Keeps homes, visitors and photos in the browser (IndexedDB) and makes photos smaller |
| `desk.js`, `desk.css` | The page itself |
| `sample.js` | The example home a first visit starts with |

- Without an account, nothing is sent to a server. Clearing the browser removes everything, so realtors are told to save a copy under **Your details**.
- When a saved home gains a field, add it to `newHome` and `cleanHome` in `logic.js`, so that older copies still open.
- The fair housing check finds common phrases only. Add one to `RULES` with a test for a phrase that must be flagged and one that must not.
