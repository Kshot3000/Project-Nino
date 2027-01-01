# Accounts and home links

Turned off until `show/cloud.json` has an address. With it empty, the realtor tools work on one device, as before, and nothing about accounts shows.

## How it works

- **Private work** (`items`): each home with its visitors and offers, the people to call, the showings and the realtor's details. Row rules let a realtor read only their own. Saving goes through `put_item()`, which refuses a save from a device that hasn't seen the newest version. `show/src/desk/sync.js` then joins the two with `merge.js` and tries again.
- **Private photos** (bucket `photos`): full size, in a folder only their owner can open. Furnished photos aren't stored, because each device draws its own.
- **A home's page** (`pages`, bucket `homes`): a separate copy with smaller photos, made when the realtor taps "Make the link". Buyers reach it through `open_home(code)`, one home at a time. Nobody can list homes.
- **What a page may show** is a fixed list in two places: `show/src/desk/public.js` and `only_public()` in the migration. Anything else is refused by the database. To show a new field, add it to both; a test checks that they agree.
- **A buyer's messages and visit requests** aren't stored. They go from the buyer's phone to the realtor as a text or an email.
- **Who can join**: only emails in `private.invited`. A row with `*` opens it to everyone.

Never put a secret key (`sb_secret_…` or `service_role`) in this repository or in the website. The publishable key is meant to be public.

## Test it on your computer

Needs Docker.

```
npx supabase start
node supabase/check.mjs        # tries to break the privacy rules as a stranger and as another realtor
NINO_URL=http://127.0.0.1:54321 NINO_KEY=<PUBLISHABLE_KEY it printed> npm run studio
```

`npm test` covers merging, syncing and what a page may show, without Docker.

## Go live

1. Make a project in the region nearest the realtors (for Illinois, `us-east-2`) and run the migration.
2. Authentication settings: email on, "Confirm email" off until there is an email sender, shortest password 10, site address `https://kshot3000.github.io/Project-Nino/new/desk.html`.
3. `insert into private.invited values ('someone@example.com');` for each person, in small letters.
4. Put the project's address and publishable key in `show/cloud.json`, with `"signup": true`. Publishing the site turns accounts on.

Before people rely on it:

- The free plan pauses a quiet project after about a week, which breaks every home link until someone restores it, and its backups can't be downloaded. The paid plan does neither.
- Supabase's own email sender only reaches the project's team, two an hour. Connect an email service, use the texts in `templates/`, turn "Confirm email" on and set `"mail": true`. Until then a forgotten password has to be reset in the dashboard.
- Storing visitors' names and phone numbers for other people calls for a privacy policy.
