# 🐦 Nest: our home, in one app

A small household hub for two humans and three cats. The home screen shows what needs attention today, and the apps live inside it.

| App | What it does |
|---|---|
| **Finance** (`finance/`) | Shared expenses, a monthly budget for each of us per category, stats, bills, savings and a home-loan calculator |
| **Pets** (`pets/`) | Meals per cat (4 a day), quick one-tap logs (coughs, sneezes, puke, litter, weird behaviour), weight, medication, vaccines, antiparasitics and vet visits, with reminders for the family Google Calendar |
| **Groceries** (`groceries/`) | One shared shopping list that looks like a paper notepad: write it down, tap to scribble it out, tear off the page when you're done |
| **Travel** | Hatching soon |

Plain HTML + JavaScript + Supabase. Installable on Android and iPhone (PWA). Hosted free on GitHub Pages at **https://kyriakipf.github.io/nest/**.

## Using it
- **Home screen:** "Today around the house" lists what needs you (meals due, medication, overdue treatments, budgets running out, what's on the shopping list). Tap a row to jump into that app.
- **Moving around:** inside an app, the bird button goes back home and the app name ▾ switches apps. Tap ☆ on a tile to pin an app so it shows first.
- **Settings (⚙️ on the home screen):** light / dark / auto appearance, check for updates, sign out.
- **Groceries tips:** add amounts with `x`, for example `milk x2`, `flour x500g`, `water x6l` (or `χ2` on a Greek keyboard). Tap an item to cross it off, hold it to change or erase it.
- **Demo account:** signing in as `demo@nest.app` shows made-up sample data that lives only on that phone and resets every day. Real data is never touched.

## How the code fits together
- `index.html`, `hub.js`, `hub.css`: sign-in, the home screen, the app switcher and settings.
- `finance/`, `pets/`, `groceries/`: the apps. They open inside the hub and share its sign-in.
- `shared/`
  - `config.js`: the Supabase address and public key
  - `theme.js`: light / dark mode, shared by every app
  - `bridge.js`: lets each app show its page title and date picker in the hub's top bar
  - `load.js`: loads each app's files with the current version so phones never use an old copy
  - `demo.js`: the demo account's sample data
  - `icons.js`: the small icons
- `sw.js`, `manifest.json`, `icons/`: what makes it installable as an app.
- `version.txt`: the app version (see below).

## Database
One Supabase project (`nest`). Everything belongs to a household, and only members of that household can read or change it.

| Area | Tables |
|---|---|
| Finance | `households`, `members`, `categories`, `budgets`, `expenses`, `savings`, `recurring`, `paydays` |
| Pets | `pets_cats`, `pets_diets`, `pets_meals`, `pets_counters`, `pets_events`, `pets_meds`, `pets_health` |
| Groceries | `groceries_items` |

Keep new sign-ups turned off (Supabase → **Authentication → Sign In / Providers** → **Allow new users to sign up** off), so only our accounts and the demo account can log in. New accounts, like the demo one, are added by hand under **Authentication → Users**.

## Updating the app
1. Change the files.
2. Put a newer version in `version.txt`, for example `2026-12-02.4` → `2026-12-02.5`.
3. Open phones show **"A new version is ready"**. Tap **Update**.

## Installing on a phone
- **Android (Chrome):** open the link → ⋮ menu → **Install app**. If it says it can't be installed, remove the old Nest from the home screen first.
- **iPhone (Safari):** Share → **Add to Home Screen**.

## Notes
- The repo is public, so anyone can see the code but **not the data**: the database rules only let household members read it. The key in `shared/config.js` is the public one and is meant to be there; never put the secret key in this repo.
- Supabase free projects pause after about a week with no use. Opening the app regularly keeps it awake.
- You need internet to load and save data.
