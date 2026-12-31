# The website around the 3D neighborhood

`npm run site` builds the explorer and every page into `dist-site/`. A push publishes it with `.github/workflows/pages.yml`.

## Make it another realtor's site

1. `settings.json`: name, photo, phone, email, brokerage, color, headline, figures and awards. The explorer takes its details from here too.
2. `public/img/agent.jpg`: a square photo.
3. `content.mjs`: town and neighborhood guides, client stories, questions and market figures.
4. For a new area, add neighborhoods to `tools/places.json` (see the main README), then take new pictures: `site/tools/capture.mjs` for each place, `site/tools/capture-block.mjs` for the street headers (now arlington-heights:2 mount-prospect:5 dawngate:1 downtown-palatine:7 winston-park:1 reseda:0 plum-grove-estates:0 rolling-meadows:0), then `site/tools/pictures.py`.

`"preview": true` shows the yellow preview line and asks search engines not to list the site. `agent.leads` can hold an address that receives inquiries as JSON; without it, the contact form opens the visitor's own email or messages app.

## Check it

Serve `dist-site/` and run `node site/tools/check.mjs <address>/`. It looks for broken links, script errors and pages that scroll sideways on phone and desktop.

## The voice guide

`assets/voice.js` puts a Talk button on every page. It listens with the browser's own speech recognition after a tap, and answers from `data/guide.json`, `data/records.json` and `data/guide-answers.json`, which the build writes. To use it on another site, see the settings at the top of the file. `shared/ask.js` turns requests into commands; add phrases it misreads to `shared/ask.test.mjs`. The guide never says who an area suits, calls it safe, or rates a school, because fair housing rules don't allow it.

## The listing pitch

`listing-pitch.html` makes a link to a seller's page. Everything about that seller is in the part of the link after `#`, so nothing is stored. `node site/tools/backtest.mjs` checks the price method against real past sales.

Two open models can be added to the guide, and run in the visitor's browser only after they choose to download them: all-MiniLM-L6-v2 to understand loosely worded questions, and Whisper tiny.en to turn speech into text on the device. `cd site/ai && npm ci --ignore-scripts && npm run build` fetches them. After changing questions, answers or articles, build the site, run `npm run vectors` there and build again. Both are Apache-2.0 files. Kokoro was left out: it needs about 90 MB, it's too slow without a fast computer, and it relies on eSpeak NG, which is GPL.
