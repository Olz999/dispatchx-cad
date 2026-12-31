# DispatchX CAD

UK ambulance CAD simulation: answer 999 calls (ECAS), triage, then dispatch resources.

## Run
```
npm install      # first time only
npm start        # build, then launch
npm run dev      # hot reload while developing
npm run dist     # make an installer for your OS
```

## Phase 2 (this build)
- **Call Stacks** page: Unallocated, Allocated, On scene, Conveying, At hospital, Closed. Pick one stack to show only that stack.
- **Resources** page: every vehicle with live location, status, incident, ETA and quick actions.
- **Allocation panel**: select an incident to see available vehicles ranked by real driving ETA, then Allocate or Stand down.
- **Game clock**: pause, or run at 1x to 20x from the top bar. Vehicles, timers and calls follow the game clock.
- **Vehicle simulation**: to scene, on scene, conveying to the nearest emergency hospital, handover, back to post. Response targets earn credits.
- **Calls**: Manual and Auto modes (volume, quiet spells, evening peaks, surges), plus background auto-calls in Manual.
- **Settings**: Screen setup (single or multiple screens; the Screens button only shows for multiple), CAD Preferences, Call Taking, Map & Region.
- **Real map data**: Settings > Map & Region downloads roads, addresses and hospitals from OpenStreetMap once per region and stores them locally.

## Avoiding rate limits
All outbound requests go through `electron/net/limiter.js`: token bucket per host, in-flight de-duplication,
disk cache with TTL (stale served on failure), retry with exponential backoff honouring `Retry-After`, and mirror failover.
Map tiles load through a local `osmtile://` protocol. Map data downloads are split into small areas and cached.
Routing runs locally on the downloaded roads, so no routing service or per-call lookups are needed.

## Roadmap
3 ECAS + Pathways triage · 4 Economy, shop, remaining settings · 5 Callers, saves, polish
