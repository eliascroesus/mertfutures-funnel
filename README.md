# MertFutures funnel

NQ & ES order flow funnel for Mert ([@mertfutures](https://www.instagram.com/mertfutures/)) on mertfutures.com. The
live pages use the Andersen funnel's light design with its orange colours (`assets/v2/style.css`) and share
`assets/site/funnel.js` (behaviour, settings in `CONFIG` at the top). Each page is the `index.html` in its own folder.

## Pages

| Address | What it is |
| --- | --- |
| `/` | Redirects to `/apply` |
| `/discord` | Opt-in: "Join The Free Discord & Trade With Me Live", the form, and Mert's four YouTube videos |
| `/apply` | "Before You Join… Watch This Video": the VSL, then the application one question at a time (contact details and phone last), then the NeetoCal calendar |
| `/booked` | After booking: "Your Call Is NOT Confirmed Yet", the thank-you video, confirm-your-call steps, the FAQ videos |
| `/not-qualified` | "Don't have the resources" answers land here: free YouTube training and the free Discord |
| `/privacy` | Privacy Policy |
| `/terms` | Terms of Service (includes the no-guarantee and risk sections) |
| `/admin` | Analytics dashboard (needs the Upstash database and `ADMIN_PASSWORD` on Vercel) |
| `/go/<name>` | Tracked short links, made in /admin |
| `/academy` | Redirects to the free Discord invite (old DM links) |
| `/apply-2`, `/v2/…`, `/disclaimer` | Old addresses: redirect to `/apply`, the matching main page, and `/terms` |

Their rows in the sheet show **V2 Design** in the Version column; older rows show V1 or V2.

**Archived:** the earlier black-and-purple pages (`/discord`, `/apply`, `/apply-2`, `/booked`) are kept in
`archive/purple-v1/`. They're not on the website (`.vercelignore`); to bring one back, move its folder back to the repo root
(they still use `assets/site/style.css` and `funnel.js`).

## Before it goes live

| What | Where | Status |
| --- | --- | --- |
| Lead sheet | Set up `google-sheets/lead-capture.gs` (steps at the top), paste the Web app URL into `leadSheetUrl` | **Empty**: nothing is saved |
| Calendar | `neetoCal` in `CONFIG` (Mert's NeetoCal embed: id, organization, slug) | Set. In NeetoCal, also set the redirect after booking to `https://mertfutures.com/booked` as a backup |
| Videos | `videos.vsl`, `videos.nextSteps`, `faqVideos` (Vimeo links) | **Empty**: "Video coming soon" boxes |
| Discord invite | `discordUrl` | Empty |
| Contact email | Footer of every page, and the three legal pages (`support@mertfutures.com`) | **Placeholder**: replace with Mert's real address |
| Discord / mentorship cards | The cards under the forms in `discord/`, `apply/`, `apply-2/`, `booked/` | Check every line with Mert |
| Calendar file text | `api/ics.js` (title and text of the Apple Calendar file) | "Strategy Call With Mert" |
| Analytics | `/admin` (see below) | Needs the Upstash database and `ADMIN_PASSWORD` on Vercel |

## Hosting

Static pages plus four small Vercel functions in `api/` (analytics, tracked links, the calendar file). On Vercel,
import this repo with the default settings (Framework: Other). Every push to the production branch redeploys.
`vercel.json` redirects `/` to `/discord`, sends `/go/<name>` to the tracked-link function and sets caching.

## Leads to Google Sheets and GoHighLevel

Same as the Jean Ivan funnel. Every opt-in is a new row of the [Mert - Master Lead Sheet](https://docs.google.com/spreadsheets/d/1wHwxLzIZPulzUi6LxP2lnWtBT7BnOHK0dG6d8VSnGcw/edit); the application answers
and the booking time fill in that person's row (matched by email). The Version column says V1 (`/apply`) or V2
(`/apply-2`). `/apply` also fills **Evals Bought** and **Trading Schedule**.

The Apps Script sends every lead to GoHighLevel once the Script properties `GHL_TOKEN` and `GHL_LOCATION_ID` are
set (run `checkGhl`). Opt-ins land in the **Discord** pipeline, finished applications move to Applied (or Not
Qualified) with a note of every answer, and booked calls move to **1:1 Mentorship**. Tags: `mert-optin`,
`mert-applied`, `mert-not-qualified`, `mert-booked`. The sheet's **GoHighLevel** menu can push older rows.
Booked calls can also be posted to Telegram (setup at the bottom of `lead-capture.gs`).

## Analytics dashboard (/admin)

The same dashboard as Jean Ivan's: tracked links (`/go/ig-bio` and so on), the funnel step by step, video watch time,
the V1/V2 test, application answers, devices and a live list. Setup on Vercel: **Storage → Create Database →
Upstash for Redis** (free) connected to this project, then **Settings → Environment Variables → `ADMIN_PASSWORD`**,
then redeploy and open `/admin`. Until then the pages work as normal and simply don't count anything.

## Editing

Settings, videos, calendar, questions (`QUESTIONS` for `/apply`; the `/apply-2` questions are in
`apply-2/index.html`) are in `assets/site/funnel.js`. Copy is in each page's `index.html`. The purple is set by the
`--accent` colours at the top of `assets/site/style.css`. The logo is `assets/site/mert-logo.png` (also the
favicon and touch icon: white M on black with a purple bar).

## /v2: the Andersen funnel design

`/v2/discord`, `/v2/apply` and `/v2/booked` are the same funnel in the Andersen funnel's light design and orange colours (white with a
faint grid): a "5 spots left" pill, "Before You Join… Watch This Video", a "See If I Qualify"
button under the VSL and "Apply Now: Only 5 Spots Left". They share `assets/site/funnel.js` with the main pages and
use `assets/v2/style.css`. They link to each other (no `/apply-2` split), and their rows show **V2 Design** in the
sheet's Version column so the two designs can be compared. They're marked `noindex`.

## Phone box

Every phone box (`/discord`, `/apply`, `/apply-2` and the /v2 pages) uses the Andersen funnel's picker: a searchable
list of every country (US, Canada, UK, Australia, Germany and UAE first), numbers formatted as they're typed and checked
with Google's libphonenumber (`assets/phone-lib.js`, `assets/lead-form.js`). It opens on the visitor's country
(Vercel's IP country via `/api/geo`, else their time zone or browser language).
