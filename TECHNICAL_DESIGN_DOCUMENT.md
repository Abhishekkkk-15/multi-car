# Technical Design Document (TDD)

Companion to GAME_DESIGN_DOCUMENT.md (design intent) and ARCHITECTURE.md (system topology). This document specifies **how** systems are implemented: data schemas, algorithms, protocols, and budgets.

---

## 1. Tech Stack Summary

| Layer | Technology | Notes |
|---|---|---|
| Client language | TypeScript (strict) | No `any` in shipped code except at third-party boundary shims |
| Build tool | Vite | Fast HMR, native ESM, code-splitting per route |
| UI | React 18+ | Menus/HUD/Garage UI only — never used for in-scene 3D objects |
| 3D rendering | Three.js via React Three Fiber (R3F) | Declarative scene graph, imperative escape hatches via refs where perf-critical |
| Physics (client-predicted + server-authoritative) | Rapier (via `@dimforge/rapier3d-compat` + `@react-three/rapier`) | Deterministic-enough fixed-timestep stepping on both client and server |
| Server runtime | Node.js + TypeScript | Shared types package with client |
| Multiplayer framework | Colyseus | Room-based, state sync via schema, built-in reconnection primitives |
| Transport | WebSockets (Colyseus default) | UDP-like unreliable channel not available in browser; mitigations in §7 |
| Package management | npm workspaces (monorepo) | `client/`, `server/`, `shared/` packages |

No database, auth, or Docker in this phase — see ARCHITECTURE.md §"Future Extension Points" for how these attach later without refactor.

### 1.1 Pinned Colyseus Version Line (established Phase 1)

As of Phase 1 implementation, `colyseus.js` (browser client) has not yet published a release compatible with `@colyseus/core` 0.17.x — the 0.17 line requires `@colyseus/schema@^4`, while `colyseus.js@0.16.22` (latest published client) requires `@colyseus/schema@^3`. Verified via `npm view` against the live registry and confirmed with an end-to-end join/state-sync/leave smoke test.

The server therefore depends directly on `@colyseus/core@^0.16.24` + `@colyseus/ws-transport@^0.16.5` (not the `colyseus` meta-package, which forces 0.17), paired with `@colyseus/schema@^3.0.76` and `colyseus.js@^0.16.22` on the client (from Phase 7 onward). **Do not bump any of these four packages independently** — re-verify the whole quartet's peer-dependency graph together before upgrading, and re-run the join/state-sync smoke test. `npm audit` flags a moderate `nanoid` advisory transitively via this line (fixed only in `@colyseus/core@0.18.0`, which reintroduces the same client/server mismatch); accepted as a known tradeoff until `colyseus.js` catches up.

---

## 2. Monorepo & Shared Types Strategy

A `shared/` package holds:
- Vehicle/Track/GameMode data schemas (TypeScript types + zod validators)
- Network message contracts (request/response/state shapes)
- Physics constants that must match bit-for-bit between client prediction and server simulation (gravity, fixed timestep `dt`, friction tables)

Both `client` and `server` packages depend on `shared` via workspace reference — **never duplicate a type**. This is the single most important rule preventing client/server desync bugs.

---

## 3. Rendering Architecture

- **Scene composition:** R3F component tree mirrors gameplay entity tree (Track, VehicleRig[], EffectsLayer, EnvironmentLighting). Each vehicle is a self-contained component subscribing to its own network/physics state slice — avoids full-tree re-renders on every physics tick.
- **Render loop discipline:** Per-frame mutation (position/rotation/wheel-spin) happens via `useFrame` imperative refs, **not** React state — React state updates are reserved for discrete events (HUD position change, race phase change). This is the standard R3F performance pattern and is non-negotiable for 60 FPS with 8 vehicles + particles.
- **Camera system:** Modular camera rig supporting Chase, Hood, Bumper, Cinematic (replay/spectator) — implemented as interchangeable strategy objects driven by a common `CameraController`, not a single monolithic switch statement.
- **LOD:** Each vehicle and major prop ships 3 LOD levels (LOD0 full detail <30m, LOD1 mid <80m, LOD2 low beyond); LOD swap driven by distance-to-camera, hysteresis band to prevent popping/flicker.
- **Culling:** Frustum culling via Three.js defaults + manual occlusion-aware chunking for track geometry (track split into sectors; only active + adjacent sectors' detail props mounted — see §5).
- **Post-processing pipeline:** `@react-three/postprocessing` composited stack — Bloom, SSR/reflections (baked reflection probes preferred over full SSR for perf on mid-range GPUs, see §13), motion blur (velocity-buffer based, intensity scales with speed), color grading per biome.
- **Materials:** PBR (metalness/roughness workflow), HDR environment maps (per-track HDRI for IBL), texture compression via KTX2/Basis at build time.

### 3.1 Phase 2 Implementation Notes

- **HDRI source:** drei's built-in `<Environment preset="...">` (pmndrs-hosted CDN) is used for Phase 2/gray-box lighting rather than a self-hosted asset, since no licensed per-track HDRI exists yet. `TrackDefinition.hdriPath` (TDD §5) replaces this preset lookup once real track art lands in Phase 5.
- **Motion blur deferred to Phase 12:** TDD's velocity-buffer motion blur needs real vehicle speed to scale intensity by, and that data doesn't exist until Phase 3 (Vehicle)/Phase 4 (Physics). Faking a speed input in Phase 2 would violate the project's no-fake-gameplay-logic rule. `postprocessing@6.39.2` (the library `@react-three/postprocessing` wraps) also ships no `MotionBlurEffect` to build on — confirmed by inspecting its type exports. Bloom and ACES Filmic tone mapping are wired now; motion blur is picked up in Phase 12 once real velocity exists.
- **Renderer tone mapping:** do not set `gl={{ toneMapping: THREE.NoToneMapping }}` on the R3F `Canvas` when using `@react-three/postprocessing`'s `<ToneMapping>` effect — that combination produced a near-black render in testing. Leave the renderer's default tone mapping (ACES Filmic) in place; the postprocessing `ToneMapping` effect layers on top without issue.
- **FPS verification is hardware-gated:** automated verification in this project's sandboxed environment runs headless Chromium with no GPU passthrough (`WEBGL_debug_renderer_info` reports Google SwiftShader, a software rasterizer). A gray-box scene measured at only 31 draw calls / 670 triangles — trivially within the <400/<2.5M budget — still ran at ~2–17 FPS there, because HDRI/shadow-map sampling is disproportionately expensive on a software rasterizer versus real GPU texture units. Automated checks in this repo therefore verify **draw calls, triangle counts, and correctness** (via `renderer.info`, screenshots, console-error checks) as the hardware-independent proxy for the TDD §13 budget. Actual 60 FPS on real mid-range GPU hardware still needs a human check before any rendering-heavy phase is trusted for shipping.

---

## 4. Vehicle Data Schema (Data-Driven Content)

```ts
interface VehicleDefinition {
  id: string;                    // stable content id, e.g. "sport_viper_01"
  displayName: string;
  class: 'sports' | 'muscle' | 'super' | 'hyper';
  unlock: { type: 'level' | 'coins' | 'default'; value: number };

  // Physical
  mass: number;                  // kg
  dimensions: { length: number; width: number; height: number };
  centerOfMassOffset: [number, number, number];

  // Performance curves (sampled, not single scalars, to allow authored feel)
  enginePowerCurveRpm: Array<{ rpm: number; torqueNm: number }>;
  topSpeedKph: number;
  gearRatios: number[];

  // Handling
  steeringCurve: Array<{ speedKph: number; maxSteerDeg: number }>;
  gripBySurface: Record<SurfaceType, number>;
  driftThreshold: { entrySlipAngleDeg: number; exitSlipAngleDeg: number };
  suspension: { stiffness: number; damping: number; travel: number };

  // Resources
  nitro: { capacity: number; regenPerSecond: number; boostForceN: number; drainPerSecond: number };
  braking: { maxForceN: number; balanceFrontRear: number };

  // Presentation
  assets: { modelPath: string; lodPaths: [string, string]; wheelBoneNames: string[]; };
  audio: { engineProfile: string; };
  customizationSlots: { paint: boolean; wheels: string[]; decalZones: string[]; neon: boolean; plate: boolean };
}
```

This schema is validated at load time with a `zod` schema mirrored in `shared/`. Designers/artists add a car by adding one JSON/TS record + asset bundle registered in a content manifest — **zero engine code changes required** for a same-class vehicle.

---

## 5. Track Data Schema

```ts
interface TrackDefinition {
  id: string;
  displayName: string;
  biome: 'city' | 'desert' | 'snow' | 'mountain' | 'night_city';
  sceneAssetPath: string;          // collision + visual geometry bundle
  hdriPath: string;
  routeGraph: {
    nodes: Array<{ id: string; position: [number, number, number] }>;
    edges: Array<{ from: string; to: string; isShortcut: boolean }>;
  };
  checkpoints: Array<{ id: string; orderIndex: number; volume: BoxVolume; routeNodeId: string }>;
  startGrid: Array<{ position: [number, number, number]; rotationY: number }>;
  boundaries: Array<{ volume: BoxVolume; type: 'soft' | 'hard' }>;
  sectors: Array<{ id: string; bounds: BoxVolume; propBundlePath: string }>; // streaming units, see §3 culling
  surfaceZones: Array<{ volume: BoxVolume; surface: SurfaceType }>; // grip modifiers (asphalt/dirt/ice/sand)
}
```

Lap validation requires checkpoints crossed **in order** per the route graph (branch-aware — a shortcut edge still satisfies the node sequence). This is computed server-side only; client checkpoint crossing is presentation/prediction only (see §7 anti-cheat).

---

## 6. Physics Model (Arcade-Focused)

Rapier provides rigid body + collider simulation; **gameplay feel is layered on top** via custom forces, not relied upon from raw rigid-body defaults:

- **Suspension:** raycast-per-wheel (4 rays) spring-damper model — not full rigid-body wheel joints — for arcade predictability and cheap CPU cost. Spring force = `stiffness * compression - damping * compressionVelocity`, clamped to travel range.
- **Wheel grip:** per-wheel slip angle/ratio computed from wheel velocity vs. body velocity at contact point; lateral grip force from a simplified Pacejka-like curve (peak-then-falloff), tunable via `gripBySurface`.
- **Drift:** triggered by handbrake input exceeding a slip-angle threshold (`driftThreshold.entrySlipAngleDeg`); while drifting, lateral grip is deliberately reduced and reapplied on a curve toward `exitSlipAngleDeg` — this is an authored feel curve, not pure simulation, per GDD pillar "fun over realism."
- **Collision response:** Rapier's default rigid-body collision resolution, scaled/clamped to avoid physically-"correct" but unfun spinouts (impulse clamping on car-car contacts specifically; full impulse retained for car-environment).
- **Nitro boost:** forward impulse applied along vehicle forward vector while nitro active and resource > 0; drains `nitro.drainPerSecond`; capped by a max-speed-under-boost value distinct from `topSpeedKph` to keep it feeling like a genuine overtake tool.
- **Air control:** reduced-authority steering/pitch torque while all 4 wheel rays miss ground, for readable jumps.
- **Landing stabilization:** angular velocity damping + brief downforce assist on landing to prevent Rapier's rigid-body tumbling from feeling unfair after a jump.
- **Fixed timestep:** simulation steps at a fixed `dt` (target 1/60s) accumulator pattern on both client (prediction) and server (authority) using the same constants from `shared/`, decoupled from render framerate.

---

## 7. Multiplayer Networking

### 7.1 Topology
Colyseus **Room** = one race instance. Room lifecycle: `Lobby` (waiting/ready-check) → `Countdown` → `Racing` → `Results` → disposal/rematch.

### 7.2 Authority Model
- **Server-authoritative simulation:** the server runs its own fixed-timestep physics step for every vehicle using the same Rapier world setup as the client (headless, no rendering).
- **Client-side prediction:** local player applies input immediately and simulates locally for responsiveness; server periodically reconciles (send authoritative state snapshot + last-processed-input-sequence; client replays unacknowledged inputs from that snapshot — standard client-side prediction + reconciliation, not naive snap-to-server).
- **Remote vehicle interpolation:** other players' vehicles are rendered via interpolation between the last two received server state snapshots (buffered ~100ms) to smooth WebSocket jitter, not extrapolated blindly.
- **Anti-cheat validation (server-side, non-negotiable):**
  - Checkpoint order/timing validated server-side against the route graph — client-reported "I finished" is never trusted.
  - Input plausibility checks (steering/throttle values within valid ranges, input rate limited to plausible Hz).
  - Position delta per tick sanity-checked against max possible displacement for that vehicle's stats (catches teleport/speed-hack attempts) before accepting into authoritative state.
  - Race results (finish time, position, lap times) are computed and stamped by the server exclusively; client never submits a "result," only continuous input.

### 7.3 State Sync
Colyseus Schema (binary delta encoding) for room state: player list, vehicle transforms (position/rotation/velocity, quantized), race phase, checkpoint progress, leaderboard-in-race. Only deltas are sent per tick, keeping bandwidth low even at 8 players.

### 7.4 Room Types
- **Public matchmaking:** join-or-create against a filtered query (game mode, track, skill band placeholder for future ranked).
- **Private room:** generated short room code (e.g. 6-char base32), shareable, joinable only by code.
- **Spectator mode:** a room connection flagged spectator — receives full state stream, sends no input, not counted in race grid/results.
- **Reconnect support:** Colyseus `allowReconnection` with a grace window; client stores `reconnectionToken` in session storage; on reconnect, client resyncs to latest authoritative snapshot rather than replaying full history.

### 7.5 Tick Rates
- Server physics/authority tick: 60 Hz internal, state broadcast: 20 Hz (bandwidth-conscious; sufficient given client interpolation) — configurable constant in `shared/`.
- Input send rate (client → server): up to 60 Hz, sequence-numbered for reconciliation.

---

## 8. Game Mode Framework

All modes implement a common `RuleSet` interface run inside the Room's state machine:

```ts
interface RuleSet {
  id: string;
  onRaceStart(ctx: RaceContext): void;
  onCheckpoint(ctx: RaceContext, playerId: string, checkpointId: string): void;
  onTick(ctx: RaceContext, dtMs: number): void;      // e.g. Knockout elimination timers
  computeStandings(ctx: RaceContext): StandingEntry[];
  checkWinCondition(ctx: RaceContext): boolean;
  hudConfig: HudModuleConfig;                          // which HUD widgets to show (e.g. elimination timer)
}
```

`ClassicRaceRuleSet`, `TimeTrialRuleSet`, `KnockoutRuleSet`, `NitroRushRuleSet`, `TeamRaceRuleSet` each implement this interface. The Room's core loop never has mode-specific `if` branches — it delegates to the active `RuleSet`. New modes register in a mode registry (id → RuleSet factory), analogous to the vehicle/track content manifest.

---

## 9. AI Bot System (Architecture, implemented in Phase 9)

- **Racing line:** precomputed spline per track (derived from `routeGraph`, offline-authored or generated via a centerline+corner-cutting heuristic), stored as a lookup the bot steers toward.
- **Difficulty tiers (Easy/Medium/Hard/Insane):** parameterize the *same* bot controller — reaction latency (artificial input delay), racing-line adherence noise, rubber-banding aggressiveness bounds, and nitro-usage aggressiveness. No separate bot "brains" per difficulty — one controller, tunable parameters, to keep this maintainable.
- **Behaviors layered on the line-follower:** obstacle/opponent avoidance (local steering correction via raycasts), overtake evaluation (gap + speed differential heuristic), defensive line-blocking (only at Hard/Insane), crash recovery (stuck-detection timer → auto-reverse-and-realign), nitro strategy (usage curve tuned per difficulty, e.g. Insane saves nitro for straights post-corner).
- Bots run through the **same server-authoritative physics/input pipeline** as human players in multiplayer (a bot is just an input source with no socket) — this guarantees no special-cased "bot physics" and keeps SP/MP code paths unified (SP is simply a local room with bots and one human, using the identical Room/RuleSet code — see ARCHITECTURE.md).

---

## 10. Visual Effects (Architecture, implemented in Phase 12)

Effects are modular emitters keyed to gameplay events, not hardcoded per-vehicle: `TireSmokeEmitter` (keyed to slip magnitude), `DustEmitter` (surface-type dependent), `NitroTrailEmitter` (keyed to nitro-active state), `CollisionSparkEmitter` (keyed to impact energy threshold), weather layers (`RainSystem`, `SnowSystem` as scene-level GPU particle systems, toggled per track config), day/night cycle as an animated directional light + skybox/HDRI blend driven by a time-of-day scalar in track config.

---

## 11. Progression / Ranked / Leaderboard Data Model (Architecture only, not persisted yet)

```ts
interface PlayerProfile {
  id: string; username: string;
  xp: number; level: number; coins: number;
  stats: { wins: number; losses: number; totalRaces: number; totalPlayTimeSec: number; fastestLaps: Record<string /*trackId*/, number> };
  rank: { tier: 'bronze'|'silver'|'gold'|'platinum'|'diamond'|'master'; mmr: number };
  garage: { ownedVehicleIds: string[]; customizations: Record<string, VehicleCustomization> };
}
```

In the current no-database phase, this shape is realized as an **in-memory/session-scoped repository behind a `ProfileRepository` interface** (see ARCHITECTURE.md persistence seam). Ranked matchmaking design targets Glicko-2 (better cold-start behavior than plain Elo for new players) — implemented in Phase 11, queue logic isolated in a `MatchmakingService` so a real DB-backed MMR store can replace the in-memory one later without touching Room code.

---

## 12. Audio Architecture

Central `AudioManager` with categorized buses (Engine, SFX, UI, Music) each with independent volume, feeding a master bus — required for a Settings screen with per-category sliders. Engine audio uses layered/crossfaded loops selected by RPM band (not a single pitch-shifted sample, which sounds unconvincing at range extremes). Positional audio (collision, other cars' engines) uses Three.js `PositionalAudio` for spatial mixing.

---

## 13. Performance Budget (Mid-Range GPU, 1080p, 60 FPS target)

| Budget Item | Target |
|---|---|
| Draw calls | < 400 per frame (instancing for repeated props, merged static geometry per sector) |
| Triangle count on screen | < 2.5M |
| Active physics bodies (client) | ≤ 8 vehicles + track statics; props are visual-only, no collider unless gameplay-relevant |
| Texture memory | Compressed (KTX2/Basis), mip-mapped, budget ~512MB VRAM for textures |
| Particle count (peak, e.g. 8-car nitro+drift) | < 20k GPU particles via instanced/GPU-driven systems, not CPU-simulated per-particle objects |
| Network bandwidth | < 20 KB/s per client at 20Hz state broadcast with delta compression |
| JS main thread frame budget | < 8ms non-render logic per frame (physics step offloaded conceptually via fixed-step accumulator, not blocking render) |

Optimization systems required to hit this (implemented in Phase 14, but architecture must not block them): frustum culling (default + sector streaming), LOD (§3), texture compression pipeline at build time, instanced rendering for repeated meshes (crowd props, barriers, trees), object pooling for particles/VFX (no per-frame GC churn from `new` allocations in hot paths).

---

## 14. Error Handling & Resilience

- Network layer: all Colyseus room operations wrapped with typed error results (never unhandled promise rejections reaching the UI layer silently) — connection failures surface a retry/backoff UI, not a frozen screen.
- Physics/content loading: malformed vehicle/track definitions fail **at content-load/validation time** (zod schema, build-time check where possible) rather than causing runtime crashes mid-race.
- Reconnection failures degrade to spectator-then-menu, never a stuck loading screen.

## 15. Testability

- `shared/` pure logic (RuleSet win conditions, checkpoint order validation, MMR calculation) is unit-testable with no rendering/network dependency.
- Server Room logic testable via Colyseus's `ColyseusTestServer` harness (headless room simulation) without a browser.
- Physics tuning validated via a headless deterministic replay harness (fixed input sequence → expected state) to catch regressions from Rapier version bumps or constant tweaks.
