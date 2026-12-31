# The showcase site

Real photographs only. `npm run studio` builds it into `dist-studio/`, which is published at `/new/`. The earlier design is in `studio/` (`npm run studio:town`).

- **Add a city:** unzip a street-walk folder, look through every photo for people and license plates, then run `python3 -I show/tools/add-streets.py <folder> [id…]`. It fills `public/streets/<id>/` and `cities.json`; the globe, city list and credits follow by themselves.
- **Add a home:** put a 360° photo per room in `public/pano/` (`name.webp` 4096×2048 and `name-s.webp` 2048×1024) and flat photos in `public/p/`, then describe it in `homes.json`. `look` is where a visitor faces first (0–1 around, degrees up, degrees of view); `doors` lead to other rooms.
- **Pictures:** `photos.json` lists the sources (Poly Haven, CC0). Street photos are CC BY-SA 4.0 and their credit must stay beside them, see `public/streets/LICENSE.txt`.
- **The guided tour:** `tour` in `homes.json` lists its stops as room, direction (0–1 around), degrees up, and the line that is shown and read aloud. Say only what the picture shows.
- Saved homes stay in the visitor's browser, and the rooms they opened stay in the tab. A visit request shows them only if the visitor ticks the box.
- **Share cards:** `public/share/` holds the picture shown when a page is texted or posted. Redraw them with `node show/tools/share-cards.cjs <address of street.html>` after changing a home, the headline or the cities. The street card needs that address.
- Homes, prices and facts are examples. Visit forms send nothing.
