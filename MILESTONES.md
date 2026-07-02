# Milestones

Concrete, checkable deliverables and acceptance criteria per phase. Where ROADMAP.md explains sequencing and *why*, this document is the definition-of-done checklist used to decide "is this phase actually complete." Each phase ends with an explicit **Exit Criteria** — the gate before moving on, per the top-level instruction to always pause for approval between phases.

---

## Phase 0 — Planning & Documentation
- [x] ARCHITECTURE.md
- [x] ROADMAP.md
- [x] MILESTONES.md
- [x] GAME_DESIGN_DOCUMENT.md
- [x] TECHNICAL_DESIGN_DOCUMENT.md
- [x] FOLDER_STRUCTURE.md

**Exit criteria:** All six documents exist, are internally consistent (schemas referenced in TDD match GDD design intent, folder structure matches ARCHITECTURE module boundaries), and are reviewed/approved by the user before any code is written.

---

## Phase 1 — Project Setup & Core Architecture
- [x] npm workspaces root configured (`package.json`, `tsconfig.base.json`)
- [x] `shared`, `client`, `server` packages scaffolded per FOLDER_STRUCTURE.md, building independently and referencing each other correctly (`shared` importable from both, no reverse imports)
- [x] Vite + React + TS client boots to a blank canvas
- [x] Node + TS server boots a minimal Colyseus server with one empty test Room
- [x] Lint (ESLint) + format (Prettier) + strict TS config shared across packages
- [x] Base test runner wired for `shared` (pure-logic unit tests) per TDD §15

**Exit criteria:** `npm install && npm run build` succeeds at root; client dev server and server dev process both start cleanly; a trivial `shared` function is unit-tested and imported successfully by both client and server.

---

## Phase 2 — Rendering Engine
- [x] R3F `Canvas` root with modular `CameraController` supporting Chase/Hood/Bumper/Cinematic strategies (TDD §3)
- [x] PBR material pipeline verified (metalness/roughness workflow rendering correctly under an HDRI)
- [x] HDR environment (IBL) loading pipeline for at least one HDRI
- [x] LOD swap system implemented and demonstrated on a placeholder-but-real (not toy-cube) test mesh with hysteresis
- [x] Frustum culling confirmed active (default) + sector-based streaming scaffold per TDD §5/§13
- [x] Post-processing stack wired (Bloom, baked-reflection-probe via HDRI IBL) with per-effect toggles — motion blur deferred, see TDD §3.1
- [x] One gray-box track layout (real scale, real collision-relevant geometry, not just a plane) renders correctly with the full pipeline active

**Exit criteria:** A camera can fly/orbit a lit, PBR, HDR-lit scene with post-processing active at a stable 60 FPS on the target mid-range budget (TDD §13), measured, not assumed.

**Verification note:** Draw calls/triangles measured objectively (31 calls, 670 triangles against the gray-box loop alone — well under the <400/<2.5M budget) and confirmed independent of the software-rendering constraint below. Raw FPS could **not** be measured against real GPU hardware in this environment — the sandboxed headless browser used for automated verification has no GPU passthrough (confirmed via `WEBGL_debug_renderer_info`: Google SwiftShader software rasterizer). A trivial 670-triangle/31-draw-call scene ran at only ~2–17 FPS there purely from software HDRI/shadow-map sampling cost, which real GPU hardware accelerates natively. **A human should re-verify actual FPS on real mid-range GPU hardware before this milestone is trusted for shipping** — see TDD §3.1.

---

## Phase 3 — Vehicle System
- [x] `VehicleDefinition` schema + zod validator implemented in `shared` exactly per TDD §4
- [x] Content manifest + loader for vehicles (`client/src/content/vehicles`)
- [x] One production-intent vehicle model integrated (real PBR materials, LOD0/1/2, correctly bound wheel bones) — not a placeholder box-car
- [x] Vehicle renders correctly in isolation (garage-preview-style turntable) and in-scene
- [x] Second vehicle of a different class added using **only** data + assets, zero engine code changes, to prove the "data-driven" claim before Phase 4 builds physics on top

**Exit criteria:** Two vehicles from different classes are visually correct, LOD-swapping properly, added without touching rendering/engine code — proving the schema is genuinely data-driven, not aspirationally so.

---

## Phase 4 — Physics System
- [x] Rapier integrated client-side (`sim/PredictionWorld.ts`) with fixed-timestep accumulator per TDD §6
- [x] Raycast suspension (4-wheel) with spring-damper implemented and tunable via `VehicleDefinition.suspension`
- [x] Slip-angle-based grip model with per-surface modifiers (`gripBySurface`)
- [x] Drift entry/exit curve implemented and demonstrably controllable (not binary/twitchy)
- [x] Collision response tuned (clamped car-car impulses vs. full car-environment impulses per TDD §6)
- [x] Nitro boost impulse + resource drain/regen working end-to-end with HUD-less debug readout
- [x] Air control + landing stabilization demonstrated on a test ramp
- [x] One vehicle fully drivable solo (keyboard + gamepad) with correct feel per GDD §4 targets

**Exit criteria:** A single vehicle is fun to drive solo — accelerates, brakes, drifts controllably, jumps and lands without unfair tumbling, boosts with nitro — validated by manual playtest against GDD §4/§13 feel targets, on the one gray-box track from Phase 2.

---

## Phase 5 — Track System
- [x] `TrackDefinition` schema + zod validator implemented in `shared` per TDD §5
- [x] Route graph authored for first real track (City) including at least one shortcut edge
- [x] Checkpoint volumes implemented, order-aware validation function unit-tested in `shared` (no rendering dependency, per TDD §15)
- [x] Boundary volumes (soft + hard) implemented and tested for both types' behavior
- [x] Sector-based prop streaming implemented and measured against perf budget
- [x] City track fully built with production-intent environment art (not gray-box) — first real content milestone

**Exit criteria:** City track is fully drivable, checkpoints validate lap completion correctly including via the shortcut, boundaries behave as designed, and the track holds the Phase 2 perf bar (60 FPS) with real environment art loaded.

---

## Phase 6 — Race Gameplay Loop
- [x] `RuleSet` interface implemented in `shared` per TDD §8
- [x] `ClassicRaceRuleSet` implemented (laps, standings, win condition)
- [x] Full race flow: grid start → countdown → race → finish → results screen, single-instance (no network yet)
- [x] HUD wired to real race state (Speedometer, Nitro meter, Minimap, Position, Lap counter, Race timer) — no placeholder HUD values
- [x] Mode registry scaffolded (even if only Classic is registered yet) proving the "add a mode = add a RuleSet" claim structurally

**Exit criteria:** A complete race — grid to results — is playable start to finish against the real City track and at least one real vehicle, with an accurate, fully-wired HUD.

---

## Phase 7 — Multiplayer Networking
- [x] Colyseus `RaceRoom` implemented per ARCHITECTURE.md §4/§8 (mode-agnostic lifecycle, delegates to `RuleSet`)
- [x] Server-side headless Rapier authority world running the same fixed tick as client
- [x] Client-side prediction + reconciliation implemented and verified smooth under simulated latency (artificial delay injected in dev)
- [x] Remote vehicle interpolation implemented (no jitter/teleporting under normal network conditions)
- [x] Anti-cheat validation live: checkpoint order server-enforced, input plausibility checks, displacement sanity checks (TDD §7.2) — verified with a deliberately malicious test client
- [x] Room creation/join, room codes, public matchmaking join-or-create, spectator mode, reconnect-with-grace-window all functional
- [x] 4+ concurrent players (real or simulated) complete a race with server-stamped, authoritative results

**Exit criteria:** Multiple real browser clients can create/join a room (by code and by public matchmaking), race with visibly correct interpolation of remote players, survive a simulated disconnect/reconnect, and receive results that a tampered client cannot falsify — demonstrated, not just claimed.

---

## Phase 8 — Garage System
- [ ] Vehicle selection screen wired to the real content manifest (all vehicles built so far)
- [ ] Interactive showroom (orbit camera, HDR studio lighting) per GDD §6
- [ ] Stat comparison UI (radar chart) driven by real `VehicleDefinition` values
- [ ] Customization (paint, wheels, decals, neon, plate) implemented and persisted per-session (real persistence deferred per Non-Goals, but the data shape/UI is fully real)
- [ ] Unlock-state display wired to `PlayerProfile` shape (even if profile is in-memory/session-scoped)

**Exit criteria:** A player can browse all available vehicles, compare real stats, customize a vehicle, and see that customization reflected in-race.

---

## Phase 9 — AI Bot System
- [ ] Racing line derived/authored for City track from its route graph
- [ ] `BotController` implemented with the four difficulty tiers as parameter sets (TDD §9) — not four separate implementations
- [ ] Obstacle/opponent avoidance, overtaking, defensive blocking (Hard/Insane), crash recovery, nitro strategy all demonstrated
- [ ] Bots run through the identical Room/RuleSet/physics pipeline as human players (verified: no bot-only code path in `sim/` or `rules/`)
- [ ] Full single-player race playable against 7 bots across all 4 difficulty tiers

**Exit criteria:** Single-player races against bots feel appropriately distinct per difficulty tier (Easy is beatable by a new player, Insane is genuinely hard), and bots recover from crashes/obstacles without getting permanently stuck.

---

## Phase 10 — Progression System
- [ ] `ProfileRepository` in-memory implementation live and wired to real race results
- [ ] XP/Level/Coins accrual rules defined and applied post-race
- [ ] Stats (wins/losses/fastest lap/total races/play time) tracked accurately across sessions (session-scoped, per Non-Goals)
- [ ] Profile screen displays real accrued data

**Exit criteria:** Completing races visibly changes XP/level/coins/stats, correctly and consistently, without requiring a database (per architecture seam in ARCHITECTURE.md §6).

---

## Phase 11 — Ranked System
- [ ] MMR calculation (`shared/math/mmr.ts`, Glicko-2 per TDD §11) unit-tested in isolation
- [ ] Rank tiers (Bronze→Master) computed from MMR and surfaced in UI
- [ ] `MatchmakingService` queue skeleton supports skill-band filtering (even if the pool is small/simulated in testing)

**Exit criteria:** Completing ranked-flagged races updates MMR correctly per Glicko-2 math (verified against known test vectors) and rank tier display updates accordingly.

---

## Phase 12 — Visual Effects
- [ ] Tire smoke (slip-magnitude-driven), dust (surface-dependent), nitro trail, collision sparks implemented as pooled/instanced emitters (no per-frame `new` allocation, per TDD §13)
- [ ] Rain and snow weather systems implemented and toggleable per track config
- [ ] Day/night cycle implemented (animated light + sky/HDRI blend)
- [ ] All effects verified against the Phase 14 perf budget preview (not deferred blindly — a quick budget check now avoids a bad surprise later)

**Exit criteria:** Full effects suite active simultaneously (8-car race, nitro + drift + rain) without dropping meaningfully below 60 FPS budget headroom.

---

## Phase 13 — Audio System
- [ ] `AudioManager` with Engine/SFX/UI/Music buses and independent volume control
- [ ] RPM-band-crossfaded engine audio (not single pitch-shift)
- [ ] Slip-angle-driven tire screech, nitro whoosh + pitch ramp, impact-energy-scaled collision SFX
- [ ] Positional audio for other vehicles/collisions
- [ ] UI audio and background music integrated with ducking during countdown callouts

**Exit criteria:** A race is fully scored — engine, nitro, tire, collision, UI, and music all present, mixed sensibly, and individually adjustable in Settings.

---

## Phase 14 — Optimization
- [ ] Full TDD §13 performance budget measured and met under worst-case load (8 players/bots, full VFX, night city track with dynamic lighting)
- [ ] Draw call count, triangle count, particle count, texture memory, bandwidth all profiled and within budget
- [ ] Any budget violations fixed (further instancing, LOD tuning, particle pooling, network delta tuning) — this phase produces fixes, not just a report

**Exit criteria:** Stable 60 FPS on defined mid-range target hardware profile under the worst-case scenario, with profiling data recorded as the baseline for future regressions.

---

## Phase 15 — Testing & Polish
- [ ] Remaining 4 tracks (Desert, Snow, Mountain, Night City) built to the same production-art bar as City
- [ ] Full vehicle roster complete (≥2 per class, 8+ total) per ROADMAP.md content scaling plan
- [ ] All 5 game modes verified playable end-to-end (Classic, Time Trial, Knockout, Nitro Rush, Team Race)
- [ ] Full regression pass across SP/MP, all difficulty tiers, all tracks, reconnect/edge cases
- [ ] UX polish pass (menu transitions, HUD legibility, accessibility basics — colorblind-safe HUD accents, remappable controls)

**Exit criteria:** The full GDD/TDD scope is playable, content-complete for launch, and performance-verified — ready for the next planning cycle (post-launch content, or the explicitly-deferred DB/auth/monetization phases).
