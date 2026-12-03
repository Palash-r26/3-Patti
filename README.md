# Teen Patti Arena (`Patti House`)

A multiplayer digital chip-tray and turn tracker built for playing **physical-card Teen Patti** with friends — keeping your real cards at the table while syncing turns, stakes, pots, sideshows, and showdowns across devices (or offline on a single shared device).

---

## Features

- **Physical-Card Companion (Online Rooms)**
  - **Create / Join Rooms** (`/create-room`, `/join-room`) with 6-character room codes, share links, and scannable QR codes.
  - **Share-First Lobby** (`/room/$roomCode`) with invite card & QR at the top, live seat readiness, host controls, and always-random first turn selection.
  - **Live Velvet Table** (`/game/$roomCode`) supporting **Blind / Unblind**, multi-select **Chaal** (`Base` + presets + custom `Other` input with balance & cap checks), **Pack** (auto-win in 2-player rounds), **Sideshow**, and **Show**.
  - **Host Settlement & Tie Split Pot** (`REVIEW` -> `COMPLETED`) allowing hosts to announce a single winner or split the pot evenly across tied contenders (`Tie · Split Pot`) with strict integer chip conservation.
  - **Game History** (`/history/$roomCode`) tracking round results and full action logs.
- **1-Device Offline Center Table** (`/offline-table`)
  - Runs 100% offline in the browser for **2–8 players** sitting around one shared phone/tablet, persisted locally in `localStorage` using the same pure game engine (`src/game/engine.ts`).
- **Themes, House Rules & Installable PWA**
  - **4 Color Themes** (`Velvet Red`, `Royal Blue`, `Championship Gold`, `Emerald Green`) with persistent `localStorage` settings (`/settings`) and pre-hydration theme loading.
  - **House Rules & Common FAQs** (`/rules`) with card hand rankings, examples, and common rulings (e.g., `K-A-2` is not a valid sequence).
  - **PWA Ready** (`/install`, `/offline`, `.output/public/sw.js` via `vite-plugin-pwa` + `public/manifest.webmanifest`).

---

## Tech Stack

- **Framework:** [TanStack Start](https://tanstack.com/start) + React 19 + TypeScript
- **Build & PWA:** Vite 8 + Nitro + `vite-plugin-pwa` (Workbox)
- **Validation & State:** Zod + `@tanstack/react-query`
- **Database:** MongoDB Atlas (`src/game/mongo.server.ts`, primary when `MONGODB_URI` is set) with PostgreSQL / Supabase fallback (`src/integrations/supabase/`)
- **Testing:** Vitest

---

## Quick Start

### 1. Install dependencies

```sh
npm install
```

### 2. Configure environment variables

Copy `.env.example` to `.env` and set your MongoDB connection string:

```env
MONGODB_URI=your_mongodb_connection_string
```

> Do not commit real credentials into the repository.

### 3. Run in development

```sh
npm run dev
```

---

## Scripts

| Command           | Description                                                        |
| ----------------- | ------------------------------------------------------------------ |
| `npm run dev`     | Start the Vite + TanStack Start dev server                         |
| `npm run build`   | Build production client/SSR bundles and PWA `.output/public/sw.js` |
| `npm run preview` | Preview the built production app                                   |
| `npm run lint`    | Run ESLint across the repository                                   |
| `npm run format`  | Format source files with Prettier                                  |
| `npm test`        | Run all Vitest unit and server tests (`vitest run`)                |

---

## Project Structure

```text
├── public/                 # manifest.webmanifest, favicon.svg/ico, PWA icons
├── src/
│   ├── assets/             # Compressed hero & oval table artwork (.jpg)
│   ├── components/
│   │   ├── arena/          # EntryForm, RoomScreen, OfflineTable, Shell, table-layout helpers
│   │   └── ui/             # Active primitives (button, dialog, switch)
│   ├── game/               # Pure engine, betting/turn/money rules, Mongo & server handlers, tests
│   ├── integrations/       # Managed Supabase client/auth helpers
│   ├── lib/                # PWA registration, error reporting, utility helpers
│   ├── routes/             # File-based TanStack routes (/, /offline-table, /room/*, /rules, /settings, ...)
│   └── test/               # Vitest setup & route smoke tests
├── drizzle/ & supabase/    # Managed schema & migrations
└── vite.config.ts          # TanStack Start + Nitro + VitePWA configuration
```
