# Donn: creator roster (demo)

A front-end demo of a marketing firm's public influencer catalogue for the **Saudi market**. Businesses browse creators, see how much of each audience is in Saudi Arabia, compare prices in SAR, build a shortlist, and send a campaign request. The firm's admins manage requests, creators and accounts.

## Saudi market setup

- **Saudi audience first.** Each creator shows the share of followers in Saudi Arabia and an estimate of how many that is. The catalogue sorts by Saudi followers by default and can filter by 10%+, 20%+ or 30%+ Saudi audience. Profiles show the top audience countries.
- **Prices in SAR, excluding 15% VAT.** The request summary and quotes show VAT separately. The VAT rate is an admin setting.
- **Mawthooq licence.** Saudi Arabia requires a Mawthooq licence from the General Authority for Media Regulation for paid influencer ads. Admins record each creator's licence number and expiry. A "Mawthooq licence on file" filter appears in the catalogue once at least one licence is recorded. No licences are pre-filled, because the source data doesn't include them.
- **Saudi details** in the demo data: +966 phone numbers, Riyadh, Jeddah and Dammam businesses, and campaigns for Founding Day, National Day and Ramadan.

There is no backend. Accounts, requests and edits are saved in the browser's `localStorage`. Each browser has its own copy of the data.

## Run it

Any static file server works:

```
python -m http.server 8000
```

Then open http://localhost:8000. You can also double-click `index.html`.

## Demo accounts

| Role | Email | Password |
|---|---|---|
| Admin | admin@donn.demo | admin123 |
| Business | sara@beantheory.demo | demo123 |

The sign-in page also has one-click buttons for both. A suspended account (`deals@spam.demo`) shows what happens when an admin blocks someone.

## Roles

**Visitors** (not signed in) can browse the catalogue, open profiles and build a shortlist. Sending a request asks them to sign in or create an account. The shortlist is kept.

**Business users** can also:
- send campaign requests, with business details filled in from their account
- track each request on **My requests** (`#/account`): status progress, the firm's quote, messages from the firm and full history
- accept or decline a quote, and cancel a request that's still new
- edit their profile and password

**Admins** get the admin area (`#/admin`) and can:
- **Dashboard**: open requests, pipeline value, confirmed bookings, requests by status, requests that need a reply, most requested creators and recent activity
- **Requests**: filter by status, search, export CSV; on each request, change the status, send a quote, message the client, keep internal notes, or delete it
- **Creators**: add, edit, delete, hide or show, feature, set custom rates, change categories, upload a photo, keep internal notes, bulk actions, export CSV
- **Users**: add users (business or admin), edit, change role, suspend or reactivate, reset passwords, delete. Admins can't demote or suspend themselves, and the last active admin can't be removed.
- **Settings**: pricing formula (with a live preview), currency, reply time, download a JSON backup, reset all demo data

Admins don't see the shortlist. Their creator profiles show an "Edit creator" button instead.

## Important: this is not secure

Roles are checked in the browser, and passwords are stored in plain text in `localStorage`. That's fine for a demo but **not** for a live site. Going live needs a server that:
- stores users with hashed passwords and issues sessions
- enforces roles on every API call (the browser check is only for display)
- stores creators and requests in a database
- sends email or WhatsApp notifications when a request arrives or changes status

The code is split so each `D.*` function in `js/core.js` maps to an API call later.

## Data

`js/data.js` holds 217 Instagram creators taken from the two sample Four Squares lists ("Saudi Arabia" and "saudi class b"). Avatars are saved locally in `assets/avatars/`.

**Caveat:** despite the list names, most of these creators are based in Kuwait and most of their followers are too. On average about 10% of their followers are in Saudi Arabia, and the highest is 39%. For a real Saudi launch, export lists of Saudi-based creators and rebuild the data (steps below). Creator contact details are deliberately **not** included, because businesses contact the firm, not the creators.

To rebuild the data from fresh list exports:

1. Download each list's JSON from `https://thefoursquares.com/data/list/<token>` into `.ref/list1.json` and `.ref/list2.json`.
2. Run `python tools/extract.py .ref .`
3. In the admin area, go to Settings and choose **Reset demo data** so the browser picks up the new file.

## Placeholders to replace before going live

- **Rates** come from a formula (admin Settings: 13 SAR per 1,000 followers, minimum 300 SAR, maximum 35,000 SAR per post), unless an admin sets custom rates on a creator.
- **Seeded users and requests** in `js/core.js` (`seedUsers`, `seedRequests`) are sample data.
- **Brand name** "Donn" and the Sadu-pattern identity are working choices.

## Files

```
index.html          page shell and all views
css/styles.css      styles (design tokens at the top)
js/core.js          data store, mock auth, pricing, shared helpers
js/app.js           public site: catalogue, profiles, shortlist, requests, sign in, My requests
js/admin.js         admin area: dashboard, requests, creators, users, settings
js/data.js          creator data (generated)
assets/avatars/     profile photos (generated)
tools/extract.py    rebuilds data.js and avatars from list JSON
```
