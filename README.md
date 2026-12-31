# DispatchX CAD

A realistic UK emergency dispatch simulation, starting with the ambulance service. You are both the call taker and the dispatcher: answer 999 calls through ECAS (Emergency Call Assessment System), triage the patient, create the incident, then allocate and manage ambulances until the job is closed.

Police and Fire are planned for later, so DispatchX is the name for the whole game.

**Current version:** 0.10.0 (Phase 8, Police Service Integration, Stage 1 of 7). Windows is the main target.

## Features

- **ECAS call taking**: structured triage with a bank of 137 call types, categories C1 to C4, and escalation when the caller's story changes.
- **Dispatch**: Call Stacks, Resources and allocation pages, with vehicles ranked by real driving ETA. Required resources depend on the incident (a cardiac arrest needs 2, a chest pain needs 1).
- **Real UK map**: OpenStreetMap, with live roads, addresses and hospitals. RTC calls are placed on realistic roads. Players need an internet connection, and there are no map downloads.
- **Vehicles**: to scene, on scene, conveying to hospital, handover, and back to post. Moving To Post is temporary cover and does not change a vehicle's base. A vehicle's base can be changed separately in Buildings.
- **Calls**: Manual and Auto call modes, procedural callers, and Auto Call Taking. C1 Auto Allocation sends exactly one resource.
- **Economy**: credits, shop, shifts, hospitals and the System Status Plan.
- **Accounts**: register, login, onboarding and shift sign on.
- **Multi-screen**: run the game across several windows, kept in sync in real time.
- **Settings**: 13 pages, grouped by tabs. Includes a building icon library and a choice of map tile source (OpenStreetMap, Geoapify, MapTiler or a custom URL).
- **Saves**: game saves hold game data only. Personal settings are stored separately. Automatic backups run on a timer, and also on quit, load and new game, with a restore list in Settings, Saves.
- **Installer and updates**: Windows installer with desktop and Start menu shortcuts. The game checks GitHub Releases for new versions, downloads them in the background, and shows an "Update available" and "Update ready" pop-up.

## Running from source

Needs Node.js. In the project folder:

```
npm install        # first time only
npm start          # build, then launch the game
npm run dev        # hot reload while developing
```

## Building the Windows installer

```
npm run dist:win       # makes the installer in the release folder
npm run release:win    # builds and publishes a GitHub Release (needs GH_TOKEN)
```

Raise `version` in `package.json` before every release, or installed games will not see an update. Set `GH_TOKEN` only in your own command window and never share it. Full steps are in `INSTALLER-AND-UPDATES.md`.

Windows Smart App Control can block an unsigned installer. A code-signing certificate is needed before a public release.

## How it is built

- Electron main process owns the single game state. The windows (React 18, TypeScript, Vite, Leaflet) sync through IPC.
- Game logic lives in `electron/game/*.js`. Triage data is in `src/shared/triage-bank.json`.
- Map data comes from `electron/geo/live.js` (Nominatim, OSRM, Overpass). Tiles load through a local `osmtile://` protocol.
- Updates are handled by `electron/updater.js` (electron-updater).
- Designed for multiplayer: the update handshake already carries a network protocol number.

## Fair use of free map services

All outside requests go through `electron/net/limiter.js`: a limit per host, de-duplication, disk caching, retry with backoff that respects `Retry-After`, and mirror failover. Tile prefetching is not used, to follow the OpenStreetMap tile policy. The free OpenStreetMap tile server is fine for one player. Before the game is shared widely, choose a hosted tile source in Settings, Map & Region.

## Roadmap

| Phase | Focus | Status |
|---|---|---|
| 1 to 6 | Shell, real map, ECAS triage, economy, callers, accounts, backups, installer, automatic updates | Complete |
| 7 | Fire Service Integration, built in six stages | Complete |
| 8 | Police Service Integration, built in seven stages | In progress (Stage 1 of 7) |
| 9 | Online Multiplayer Development | Planned |
| 10 | Apple (Mac) Development | Planned |
| Later | Specialist incidents, Triage scoring, hosting and website | Planned |
| On hold | HEMS (air ambulance) | On hold |

The same roadmap and a changelog are in the game under Settings, About.
