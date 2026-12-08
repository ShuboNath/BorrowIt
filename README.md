# BorrowIt

## Team SSVM

Shubo Debnath, Vatsal Raviya,  Manush Paragkumar Khatri, Sadman Arif Wamim, Jevinkumar Shantibhai Sutariya

## About the system
BorrowIt is a peer-to-peer marketplace for borrowing and renting items from verified neighbours in Montreal. It was built by Team SSVM for SOEN 6841 (Software Project Management) as a Progressive Web App, using plain HTML, CSS and JavaScript on the front end and Supabase for the database, photo storage and live sync.

**Live app:** [shubonath.github.io/BorrowIt](https://shubonath.github.io/BorrowIt/)

The same link works on a phone, a tablet or a laptop. To install it as an app, tap **Install** on the banner on the Search page, or go to **Profile > Add BorrowIt to home screen**. On an iPhone, open the link in Safari, tap **Share**, then **Add to Home Screen**.

> This is a prototype. No real money moves, and no real identity documents should be used. The ID check, cards and bank accounts use sample data.

## Demo accounts

| Username  | Password |
|-----------|----------|
| `ryan`    | `123`    |
| `david`   | `123`    |
| `adam`    | `123`    |
| `support` | `123`    |

You can also tap **Create an account** to sign up and go through the ID verification with a sample card.

## Key design decisions

- **No double booking:** a PostgreSQL exclusion constraint (`bookings_no_overlap`) rejects two overlapping approved or active bookings of the same item, even when both approvals arrive at the same moment. Approving one request declines the overlapping ones automatically.
- **Code-confirmed handover:** each person gets their own 6-digit code. The phone checks the code itself, so this step works with no signal.
- **Offline checklist:** checklist entries and photos are saved on the phone (IndexedDB) and uploaded when the connection comes back. Each entry has an ID created on the phone, so an entry sent twice is saved only once.
- **Privacy (Quebec Law 25):** only the result of the ID check is stored, never the ID or selfie images. Only the last digits of a card or bank account are kept, and only the postal area, never a live location. Users can download or delete their data.
- **Money:** rent is charged at handover, and the deposit is held, then released or split at the end. The owner receives the rent minus a 10% commission.

## Project structure

```
index.html            app shell and loading screen
manifest.webmanifest  app name, icons and colours for installing
sw.js                 service worker: opens offline, caches photos
css/app.css           all styles (mobile first, sidebar on larger screens)
js/config.js          Supabase connection and commission rate
js/store.js           in-memory data, offline queue, live sync
js/backend-*.js       Supabase backend and local demo backend
js/logic.js           business rules: deposits, availability, ratings, statuses
js/actions.js         every write: requests, approvals, checklists, disputes
js/screens/*.js       one module per screen
js/seed.js            sample data
sql/schema.sql        database schema and sample data
sql/reset.sql         restores the sample data
```

## Known limitations

- Sign-in uses a username and password rather than email, and passwords are kept readable to make development and testing easier. A public release would use Supabase Auth with hashed passwords and stricter database access rules.
- ID checks, card holds and payouts use sample data. A public release would connect a payment provider and an ID verification service.
- Notifications appear only while the app is open.
- A handover can start before the booked pickup date, so it can be shown live in a demo. A public release would enforce the date.
- The app has been tested on laptops and Android phones, not yet on iPhones.


## AI use log

We used AI assistants throughout the project. The team set the direction, made the decisions and reviewed, corrected and tested everything before it was used. Our reflection on AI use is in Section 7 of the D5 report.

| Period | Deliverable | Tool | What AI helped with | What the team did |
|---|---|---|---|---|
| October | D1 | ChatGPT | Brainstorming the problem space and an outline for the market analysis | Ran the survey and the Facebook group posts, checked sources and wrote the analysis |
| Nov 1 to 9 | D3 | ChatGPT | Finding gaps in the requirements, function point and COCOMO calculations, first risk estimates | Set the requirements and MoSCoW priorities, cut an estimate of over 400 hours down to a 200-hour plan with a 20-hour buffer, and replaced the suggested GPS check with the code swap |
| Nov 20 to 22 | D4 | Claude | Auditing progress against D3, earned value figures, drafting the progress report | Corrected requirement statuses (B1 and E2 from complete to partial) and the late-fee rule |
| Nov 23 to Dec 6 | D5 system | Claude, with ChatGPT for some UI questions | Generating most of the app code (screens, styles, offline queue, live sync, booking logic), the SQL schema and sample data, and debugging | Chose the architecture and key rules (Supabase, no double booking, code swap, deposit tiers), reviewed every change, tested on a laptop and an Android phone, and decided what to leave out |
| Dec 4 to 7 | D5 report and presentation | Claude | Drafting the final report, slides, presentation script and this README | Checked every figure and claim, rewrote sections, and replaced terms not covered in the course |

**Corrections we made to AI output:**

- Rejected Firebase, because it can't block overlapping bookings in the database.
- Rejected a GPS check at handover, because it fails indoors and offline and tracks location (Law 25).
- Rejected storing full card numbers, which would break our privacy requirement.
- Fixed a service fee that was charged to the borrower and also deducted from the owner's payout.
- Changed the code swap so both codes stay on screen until both people have entered them.
- Removed wording that put one project manager in charge, since our team decides by majority.
- Replaced estimation and tracking terms that our course doesn't use (such as PERT, SPI and CPI) with the methods we actually applied.
