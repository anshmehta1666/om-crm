# Om Agarbatti CRM

POS, stock, customers, invoices and a sales dashboard for Om Agarbatti.
React + Vite + Tailwind, with a **Supabase** database so your data is saved in the cloud and
available on every device after you log in.

## What is saved to the database
Every change is saved automatically (a second after you make it):
products & stock, categories, customers, sales/invoices and the stock-movement history.
The pill at the top shows **Saved to cloud**. If the internet drops, you can keep working;
it says **Offline** and saves everything when the connection is back.

## Logging in
* **Main login** – username `om` (Supabase account `om@omagarbatti.app`).
* **Dashboard** – a second password, checked on the server (never written in the code).

Change passwords: see the last lines of [`supabase/schema.sql`](supabase/schema.sql).

## Run on your computer
```bash
npm install
npm run dev        # opens http://localhost:5173
npm run build      # makes the production site in /dist
```

## Put it online with GitHub Pages

### Easiest: publish the ready-made `docs` folder (no build step on GitHub)
1. Upload the `docs` folder to the top level of your repository.
2. **Settings → Pages → Build and deployment → Source: Deploy from a branch → Branch `main`, Folder `/docs` → Save.**
3. Wait about a minute, then open `https://<your-user>.github.io/<repo>/`.

After you change the code, run `npm run build:docs` and upload the new `docs` folder again.

### Alternative: automatic build with GitHub Actions
Keep `.github/workflows/deploy.yml`, set **Settings → Pages → Source: GitHub Actions**, and every push to `main`
builds and publishes the site.

## Supabase settings (one time)
* Sign-ups are already closed by the database itself (see `supabase/schema.sql`), so only the owner account can exist.
  (Optional extra: Authentication → Sign In / Providers → turn OFF "Allow new users to sign up".)
* The browser only uses the *publishable* key (safe to be public). Your data is protected by
  Row Level Security: each login can only read and write its own rows.
* To use another Supabase project: run `supabase/schema.sql` in its SQL Editor, create the user, and set
  `VITE_SUPABASE_URL` / `VITE_SUPABASE_KEY` (see `.env.example`).

## Project layout
```
src/App.jsx              the whole app (screens, POS, stock, customers, dashboard)
src/lib/cloud.js         talks to Supabase: login, load, save only what changed
src/lib/useCloudSync.js  React hook that keeps the app and the database in step
src/lib/config.js        Supabase URL + public key
public/                  app icons, manifest, service worker (installable app)
supabase/schema.sql      the database tables and security rules
.github/workflows/       automatic deploy to GitHub Pages
```

## How the data works (Supabase is the only source of truth)
* There is **no built-in sample data** and the browser keeps **no copy** of your shop data.
  After login every list (products, categories, customers, invoices, stock history) is read from Supabase.
* Every change is written to Supabase, then the screen is re-read from it to confirm.
* Every 30 seconds, and whenever you come back to the app, the lists are re-read, so something added or
  deleted on one device shows up on the others. A screen that is out of date can never bring back a product
  that was deleted on another device (changes to existing rows are *updates*, never re-creations).
* If the database cannot be reached the app says so (with a **Try again** button) instead of showing old data.
* An empty database shows empty screens and zero totals. Nothing is ever created automatically.
* Older versions kept a private copy in the browser. If one is found it is shown once so you can
  **import** or **discard** it, and then it is deleted from that device.

## Good to know
* Two devices changing the *same* item at the *same moment*: the last save wins.
* A copy of the database taken before the clean-up lives in the `backups` schema in Supabase
  (`backups.products_20261225`, `customers`, `sales`, `categories`).
