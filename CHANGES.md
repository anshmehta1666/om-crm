# Change log: Supabase as the single source of truth

## Root causes found
1. **Old copy kept in the browser.** The app saved products/customers/sales in `localStorage` and loaded them first,
   so each device had its own private copy. Deleting on one device never changed the others.
2. **Deleted data was uploaded again.** On login, if the database had no products/customers/sales, the app *uploaded
   this browser's saved copy* to the database. Delete everything on one device and the next device re-created it.
3. **Built-in sample data.** `INITIAL_CATEGORIES / INVENTORY / CUSTOMERS / SALES` seeded every fresh browser and were
   uploaded to the database (4 sample categories were found in your database and removed).
4. **Stale screens could re-create rows.** Saving used "insert or update", so editing a product that another device
   had already deleted inserted it again.
5. **Page cache.** GitHub Pages lets browsers keep the page for 10 minutes and the service worker kept old files.
6. **The live site was not this project.** The page served at the live address has a different title and makes no
   requests to Supabase, so it still runs a browser-only version.

## Files changed
* `src/App.jsx`: removed all sample data and `localStorage` persistence; state starts empty and is filled from
  Supabase; loading / error / empty states; one-time import-or-discard of old device data; logout clears the screen.
* `src/lib/cloud.js`: new rows are inserted, existing rows are updated with `PATCH` (a row deleted elsewhere is not
  re-created), deletes, post-save confirmation, partial reloads.
* `src/lib/useCloudSync.js`: database-first loading, no uploading of browser data, re-read after saves, every 30 s,
  on focus and when back online.
* `src/main.jsx`, `public/sw.js`: cache version `om-crm-v5`, old caches deleted, page requests bypass the HTTP cache,
  automatic reload when a new version takes over, never touches Supabase requests.
* `README.md`, `CHANGES.md`.
