# BorrowIt

BorrowIt is a trusted peer-to-peer marketplace for borrowing and renting items from verified neighbours in Montreal. It's a clickable prototype for SOEN 6841, built as a Progressive Web App (PWA). The front end is plain HTML, CSS and JavaScript, and Supabase provides the database, photo storage and live sync.

The same link works on a phone, a tablet or a PC. It can be installed with its own icon: tap **Install** on the home screen banner, or **Profile > Add BorrowIt to home screen**. Android and PC Chrome or Edge show the install dialog directly. On an iPhone the app shows the steps (in Safari: **Share**, then **Add to Home Screen**).

> This is a prototype. No real money moves, and no real identity documents should ever be used. The ID check, cards and bank accounts are simulated.

---

## 1. Set up the database (once)

1. Open your project at [supabase.com](https://supabase.com).
2. In the left menu, go to **SQL Editor**, then **New query**.
3. Open `sql/schema.sql`, copy all of it, paste it into the editor and click **Run**.
4. It should end with `Success`. This step creates the tables, the photo bucket, the double-booking rule and the sample data.

`js/config.js` already contains the project URL and the public anon key. Never put the `service_role` key in the code.

## 2. Put it online with GitHub Pages

1. Push this folder to a GitHub repository. `index.html` must be at the root of the repository.
2. On GitHub, go to **Settings**, then **Pages**.
3. Under **Build and deployment**, choose **Deploy from a branch**. Pick branch `main` and folder `/ (root)`, then click **Save**.
4. After a minute or two the site is live at `https://<your-username>.github.io/<repo-name>/`.

The site needs HTTPS (GitHub Pages provides it) for the camera, offline mode and installing to the home screen.

To try it on your own computer first, run `python3 -m http.server 8000` in this folder and open `http://localhost:8000`.

## 3. Demo accounts

Every demo account uses the password `123`.

| Username  | Who                                        | Starting data                                                                 |
|-----------|--------------------------------------------|-------------------------------------------------------------------------------|
| `ryan`    | Student at Concordia, borrows and lends    | Lends headphones (now rented to Adam) and a drawing kit                       |
| `david`   | Lender in the Plateau, also borrows         | Canon DSLR, projector, drill, ladder, tent, speaker. Has a request from Adam waiting |
| `adam`    | McGill student, lends for free             | Calculator, suit, dolly, textbook, lab coat, snow shovel, power adapter        |
| `support` | BorrowIt support agent                     | Dispute and report console                                                    |

Anyone can tap **Create an account** to sign up live, then go through the ID verification with a sample card.

## 4. Suggested demo (PC as David, phone as Ryan)

1. **PC:** sign in as `david`. **Phone:** sign in as `ryan`.
2. **Phone:** search for "camera", open the **Canon EOS DSLR kit** and point out the ID verified badge and the $300 deposit. Tap **Request to rent**, pick two days and send.
3. **PC:** a notification pops up. Open the request and tap **Approve**.
4. Both devices: open the booking and tap **Start handover**. Each screen shows its own 6-digit code. Read the codes to each other and type them in. A wrong code is rejected.
5. **Phone:** do the checklist. Choose a condition and take a photo for each item. The photos appear on the PC live. To show offline mode, turn on airplane mode in the middle of the checklist and keep going, then turn it off and watch everything sync.
6. Both tap **Confirm handover**. The rental becomes active, the rent is charged and the deposit hold is placed.
7. **Return:** tap **Start return** on both, swap the new codes and do the return checklist. Mark the lens as **Damaged** and add a note.
8. **PC:** tap **Open a dispute**. **Sign in as `support`** (for example in another browser window), open the case, compare the pickup and return photos side by side, then split the deposit and resolve it.
9. Both leave reviews. A review stays hidden until both people have written one.

Other things you can show: free borrowing (Adam's items), the **Free or rent** mode (David's drill), adding a listing with photos and a custom checklist, the automatic deposit tiers, asking for more days, chat, filters, transaction receipts, blocking and reporting, and deleting your data (Law 25).

## 5. Reset the demo data (optional)

After rehearsing you can go back to the starting data:

1. Supabase, **SQL Editor**, **New query**.
2. Paste the contents of `sql/reset.sql` and click **Run**.
3. Reload the app on every device.

This doesn't change any tables. It only replaces the data. Photos you uploaded stay in storage but are no longer used.

## 6. Demo mode (no internet)

Open the site with `?mode=local` at the end of the address, for example `https://<user>.github.io/<repo>/?mode=local`. All data then stays inside that one browser, so the screens still work without Supabase. Devices don't sync in this mode, but it's a good backup if the Wi-Fi fails. The app also offers this mode if it can't reach Supabase when it starts.

## 7. How it is built

```
index.html            app shell and loading screen
manifest.webmanifest  PWA settings (name, icons, colours)
sw.js                 service worker: app opens offline, photos are cached
css/app.css           all styles (deep teal theme, mobile first, sidebar on PC)
js/config.js          Supabase URL and public key, commission rate
js/store.js           in-memory data, offline outbox (IndexedDB), realtime sync
js/backend-*.js       Supabase backend and local demo backend (same interface)
js/logic.js           business rules: deposits, availability, ratings, statuses
js/actions.js         every write: requests, approvals, checklists, disputes
js/screens/*.js       one module per screen
js/seed.js            sample data, used by demo mode and to generate the SQL
sql/schema.sql        database setup (run once)
sql/reset.sql         reset to the sample data
tools/gen-sql.mjs     regenerates the SQL from js/seed.js (node tools/gen-sql.mjs)
```

Main design points, matching the D3 report:

- **No double booking:** the PostgreSQL exclusion constraint `bookings_no_overlap` rejects two overlapping approved or active bookings of the same item, even if they arrive at the same moment. When one request is approved, the overlapping open requests are declined automatically.
- **Code-confirmed handover:** each person gets their own 6-digit code. The phone compares the codes itself, so this step works with no signal.
- **Offline checklist:** checklist entries and photos are saved in IndexedDB and sent when the connection comes back. Each entry has its own ID created on the phone, so an entry that gets sent twice is saved only once.
- **Privacy (Law 25):** the app stores only the result of the ID check, never the ID or selfie images. Only the last digits of a card or bank account are kept, and only the postal area, never a live location. Users can download or delete their data.
- **Money:** rent is charged at handover, and the deposit is held and then released or split at the end. The owner's payout is the rent minus the 10% commission. All of this is shown as status changes only.

## 8. Prototype shortcuts (for the report)

- The demo login stores passwords in plain text, and the database rules allow the public key to read and write everything. A real launch would use Supabase Auth and strict row-level security.
- Handover codes are stored as plain text so both phones can show them. The full system would store only short-lived hashes.
- ID checks, card holds and payouts are simulated (Stripe Identity and Stripe Connect in the full system).
- System steps, such as starting the rental after both people confirm, run on the owner's device instead of on a server.
