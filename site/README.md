# The website around the 3D neighborhood

`npm run site` builds the explorer and every page into `dist-site/`. A push publishes it with `.github/workflows/pages.yml`.

## Make it another realtor's site

1. `settings.json`: name, photo, phone, email, brokerage, color, headline, figures and awards. The explorer takes its details from here too.
2. `public/img/agent.jpg`: a square photo.
3. `content.mjs`: town and neighborhood guides, client stories, questions and market figures.
4. For a new area, add neighborhoods to `tools/places.json` (see the main README), then take new pictures with `site/tools/capture.mjs` and `site/tools/pictures.py`.

`"preview": true` shows the yellow preview line and asks search engines not to list the site. `agent.leads` can hold an address that receives inquiries as JSON; without it, the contact form opens the visitor's own email or messages app.

## Check it

Serve `dist-site/` and run `node site/tools/check.mjs <address>/`. It looks for broken links, script errors and pages that scroll sideways on phone and desktop.

## The voice guide

`assets/voice.js` puts a Talk button on every page. It listens with the browser's own speech recognition after a tap, and answers from `data/guide.json`, `data/records.json` and `data/guide-answers.json`, which the build writes. To use it on another site, see the settings at the top of the file. `shared/ask.js` turns requests into commands; add phrases it misreads to `shared/ask.test.mjs`. The guide never says who an area suits, calls it safe, or rates a school, because fair housing rules don't allow it.

## The listing pitch

`listing-pitch.html` makes a link to a seller's page. Everything about that seller is in the part of the link after `#`, so nothing is stored. `node site/tools/backtest.mjs` checks the price method against real past sales.
