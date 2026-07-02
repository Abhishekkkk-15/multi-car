# Architecture

System topology, module boundaries, and extension seams. Read alongside TECHNICAL_DESIGN_DOCUMENT.md (implementation specifics) and FOLDER_STRUCTURE.md (physical layout).

---

## 1. High-Level Topology

```
                         ┌───────────────────────────┐
                         │        Browser Client       │
                         │                             │
                         │  React (Menus/HUD/Garage)   │
                         │  React Three Fiber (Scene)  │
                         │  Rapier (client prediction)  │
                         │  Colyseus.js client SDK      │
                         └──────────────┬──────────────┘
                                        │ WebSocket
                                        │ (state sync, input)
                         ┌──────────────▼──────────────┐
                         │        Colyseus Server        │
                         │                               │
                         │  Room (per-race instance)     │
                         │   ├─ RuleSet (game mode)       │
                         │   ├─ Rapier (headless, authority)│
                         │   ├─ Anti-cheat validators      │
                         │   └─ State schema (broadcast)   │
                         │                               │
                         │  MatchmakingService            │
                         │  ProfileRepository (in-memory)  │
                         └───────────────────────────────┘
```

Single Node process hosts the Colyseus server in this phase (no separate matchmaking microservice yet — see §6 for the seam that allows splitting later).

---

## 2. Monorepo Layout (packages, not folders — see FOLDER_STRUCTURE.md for files)

- **`shared`** — types, zod schemas, physics/network constants, RuleSet interfaces, pure game-logic functions (win conditions, checkpoint validation, MMR math). Zero dependency on React, Three.js, or Colyseus server internals. This is the contract both sides compile against.
- **`client`** — Vite + React + R3F application. Depends on `shared`. Never imports server-only code.
- **`server`** — Colyseus + Node application. Depends on `shared`. Never imports React/Three.js/client-only code.

Enforced via package boundaries (each is its own npm workspace with its own `package.json` and explicit dependency list) — a cross-boundary import is a build error, not just a lint warning.

---

## 3. Client-Side Module Boundaries

- **`app/`** — routing/screen composition, top-level providers (audio, settings, network connection context).
- **`scene/`** — R3F components: Vehicle rig, Track renderer, Camera rig, Effects layer, Environment/lighting. Pure rendering + local prediction; **no game rules logic lives here** (rules live in `shared` RuleSets, scene only reflects state).
- **`net/`** — Colyseus client wrapper: connection lifecycle, room join/create/reconnect, message send/receive typed via `shared` contracts, client-side prediction & reconciliation buffer.
- **`sim/`** — client-local Rapier world used for prediction; consumes the same `shared` physics constants/vehicle definitions the server uses, guaranteeing prediction and authority stay close enough that reconciliation corrections are small/imperceptible.
- **`ui/`** — React menu/HUD/garage components. Subscribes to a thin state layer (see §5) — never reaches into Three.js scene internals directly.
- **`state/`** — client-side state layer (see §5) bridging network/sim events to React-consumable state without funneling per-frame data through React.
- **`content/`** — vehicle/track content manifests + asset loading/streaming.
- **`audio/`** — `AudioManager` and bus routing.

## 4. Server-Side Module Boundaries

- **`rooms/`** — one Colyseus `Room` subclass per top-level flow (`RaceRoom` handles Lobby→Countdown→Racing→Results for all game modes, delegating mode-specific behavior to the active `RuleSet` — **not** one Room subclass per mode, to avoid duplicating lifecycle/reconnect/anti-cheat code five times).
- **`sim/`** — headless Rapier world, stepped at fixed tick, authoritative vehicle state.
- **`rules/`** — `RuleSet` implementations (Classic/TimeTrial/Knockout/NitroRush/TeamRace) + the mode registry.
- **`validation/`** — anti-cheat checks (input plausibility, displacement sanity, checkpoint-order enforcement) run every tick before accepting client input/state into authority.
- **`matchmaking/`** — `MatchmakingService`: public queue join/leave, room code generation/lookup for private rooms, spectator admission. Isolated so it can later move to its own process/service without touching Room internals.
- **`persistence/`** — `ProfileRepository` interface + current in-memory implementation (see §6).
- **`ai/`** — bot controller, racing-line data, difficulty parameter sets. Bots are constructed as an input source implementing the same interface a networked player's input does, so `RaceRoom`/`sim` code has no bot-specific branching.

---

## 5. Client State Strategy: React vs. Imperative

Three distinct state tiers, deliberately kept separate to hit the 60 FPS budget:

1. **Per-frame simulation state** (vehicle transforms, wheel spin, camera position) — lives in refs/Rapier world, mutated in `useFrame`, **never** in React state. Touching React state at 60Hz for 8 vehicles would blow the render budget.
2. **Discrete gameplay state** (race phase, position standings, lap count, nitro percentage rounded for display) — a small Zustand-style store (or React context + selective subscriptions) updated on discrete events/at a throttled rate (e.g. HUD numeric readouts at 10–15Hz, not 60Hz), consumed by `ui/` components.
3. **App/session state** (menu navigation, settings, connection status, profile) — standard React state/context, low frequency.

This tiering is the primary defense against the classic R3F pitfall of "physics-driven re-renders murder framerate."

---

## 6. Persistence & Auth Extension Seam (No DB Today, By Design)

Per project constraints, there is no database or auth in this build. To avoid a future rewrite:

- All player/profile/room-history reads and writes go through a `ProfileRepository` **interface** (`get`, `save`, `updateStats`, `listLeaderboard`, etc.), currently backed by an in-memory `Map`-based implementation scoped to server process lifetime.
- All identity is currently a **session-scoped client-generated display name + ephemeral session id** (no login). The seam for real auth is a `SessionContext` passed into Room/handlers — swapping in a JWT/OAuth-derived identity later means replacing how `SessionContext` is populated, not touching gameplay code.
- When a database is introduced later, only `persistence/` implementations change (e.g., swap in a Postgres/Redis-backed `ProfileRepository`) — `rooms/`, `rules/`, `sim/` code has zero knowledge of storage technology.
- Leaderboards (§9 GDD) are modeled as **read projections over race-result records**, so introducing persistent storage later is additive (start persisting results), not a redesign.

## 7. Deployment Seam (No Docker Today, By Design)

Server is a single deployable Node/TypeScript process with a clear `start` entrypoint and externalized config (port, tick rate, max rooms) via environment variables read once at boot into a typed config object — this is what makes containerization later a packaging exercise, not a code change. No filesystem or in-process assumptions that would break under a container (no hardcoded local paths, no reliance on host machine identity).

---

## 8. Game Mode Framework (Architecture View)

See TDD §8 for the `RuleSet` interface. Architecturally, the key decision is that **`RaceRoom` is mode-agnostic** — it owns connection lifecycle, reconnection, spectator admission, and the physics tick loop, and calls into the active `RuleSet` for anything mode-specific (win conditions, standings, elimination timers, HUD config). This is what makes "adding a mode" a Phase-6-scope task (implement one `RuleSet`) rather than a re-architecture.

---

## 9. Anti-Cheat Boundary

Drawn explicitly: **anything the client reports about race outcome is a hint, never a fact.** The server independently simulates and validates:
- Checkpoint crossing order/time (server's own collision detection against `TrackDefinition.checkpoints`, not client-reported events)
- Position/velocity plausibility (rejecting/clamping updates outside physically possible bounds for the vehicle's stats)
- Final results (server stamps finish time/position; this is the only value persisted/broadcast as canonical)

This boundary is enforced at the `validation/` module and is a hard dependency of `rooms/` — a `RuleSet` cannot bypass it.

---

## 10. Asset Pipeline (Architecture)

Source assets (Blender-authored or licensed Sketchfab/CGTrader/KitBash-tier models) are processed at build/import time: glTF/GLB as the runtime format, Draco/Meshopt compression for geometry, KTX2/Basis for textures, LOD variants authored or generated per asset, HDRI environments pre-filtered for IBL. A `content/` manifest maps content ids (`VehicleDefinition.id`, `TrackDefinition.id`) to their processed asset bundle paths, decoupling gameplay data from raw file layout so asset reorganization never touches gameplay code.

---

## 11. Scalability Notes

- **Horizontal room scaling:** Colyseus supports multi-process/multi-node scaling via its presence/driver layer; not activated in this phase (single process is sufficient for initial scope) but `matchmaking/` is isolated specifically so this is a config/infra change later, not a code rewrite.
- **Content scaling:** vehicle/track counts scale by adding data + assets to manifests (§10), not by touching `sim/`, `rules/`, or `net/` code — validated by the "add a car with zero engine diffs" test implied in TDD §4.
- **Team/mode scaling:** new `RuleSet`s and new HUD modules are additive registrations, not core-loop edits (§8).

---

## 12. Key Architectural Risks & Mitigations

| Risk | Mitigation |
|---|---|
| Client/server physics drift causing visible rubber-banding | Shared constants package (§2), reconciliation buffer sized generously, correction smoothing rather than hard snap |
| React re-render storms from physics-driven state | Strict 3-tier state discipline (§5), enforced in code review checklist |
| Mode-specific logic leaking into core Room loop | `RuleSet` interface is the only sanctioned extension point; PR review checklist item |
| Asset bloat blowing perf budget | Build-time compression pipeline + LOD mandatory for any new content-manifest entry |
| Future DB/auth retrofit requiring rewrite | Repository/interface seams (§6) established from day one even while backed by in-memory implementations |
