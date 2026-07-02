# Roadmap

High-level phase sequence and what "done" means for each phase before moving on. Detailed, checkable deliverables live in MILESTONES.md — this document explains *why* the phases are ordered this way and what depends on what.

---

## Ordering Rationale

The order is deliberately **bottom-up on technical risk, top-down on player-visible value once the core loop exists**:

1. Get a car physically drivable on a track before anything else (Phases 1–6) — this is the single biggest risk area (physics feel + rendering perf) and every other system depends on there being a "race" to attach to.
2. Networking (Phase 7) comes immediately after a solid single-instance race loop exists, because retrofitting authoritative networking onto a client-only game later is exactly the kind of rewrite this whole document structure is trying to avoid. Multiplayer is proven early, even if content is still minimal.
3. Content-expanding systems (Garage, AI, Progression, Ranked) come after the loop is networked, because they're additive to a proven core rather than prerequisites for it.
4. Visual/audio polish (Phases 12–13) intentionally comes after gameplay systems, not before — polishing a loop that's still changing wastes effort. Baseline visuals exist from Phase 2 onward (this is not a "gray-box then reskin" plan, see MILESTONES §Phase 2), but the *effects* layer (particles, weather, day/night) is late.
5. Optimization (Phase 14) is a dedicated pass, not a hope — performance budgets from TDD §13 are checked continuously (see "Continuous Requirements" below), but a focused pass happens once all systems that consume the frame budget exist.
6. Testing & Polish (Phase 15) closes the loop.

---

## Phase Sequence

| Phase | Name | Primary Deliverable | Depends On |
|---|---|---|---|
| 0 | Planning & Documentation | This document set | — |
| 1 | Project Setup & Core Architecture | Monorepo scaffold, `shared`/`client`/`server` packages wired, CI-ready lint/build/test scripts | 0 |
| 2 | Rendering Engine | R3F scene bootstrapped, camera rig, PBR/HDR pipeline, one gray-box-but-lit track loads at 60 FPS | 1 |
| 3 | Vehicle System | `VehicleDefinition` schema live, one fully-rigged vehicle rendering with LOD | 2 |
| 4 | Physics System | Rapier suspension/grip/drift/collision/nitro/air-control per TDD §6, vehicle is drivable solo | 3 |
| 5 | Track System | Route graph, checkpoints, boundaries, sector streaming; first real track (City) | 4 |
| 6 | Race Gameplay Loop | `RuleSet` framework, Classic Race mode playable start-to-finish offline | 3, 4, 5 |
| 7 | Multiplayer Networking | Colyseus `RaceRoom`, authoritative sim, client prediction/reconciliation, room codes, reconnect | 6 |
| 8 | Garage System | Selection/showroom/customization UI wired to real vehicle data + unlock stubs | 3, 7 (profile shape) |
| 9 | AI Bot System | `BotController` with 4 difficulty tiers, playable single-player race | 6 |
| 10 | Progression System | XP/level/coins accrual wired to `ProfileRepository` (in-memory), stats tracked | 7, 9 |
| 11 | Ranked System | MMR calculation, rank tiers surfaced in UI, matchmaking queue skeleton | 7, 10 |
| 12 | Visual Effects | Tire smoke, dust, nitro trails, collision sparks, rain/snow, day/night cycle | 2, 4 |
| 13 | Audio System | `AudioManager`, engine/nitro/tire/collision/UI/music, mixed buses | 6 |
| 14 | Optimization | Perf budget (TDD §13) verified under 8-player/8-bot full-VFX load | 12, 13 |
| 15 | Testing & Polish | Full regression pass, UX polish, remaining 4 tracks + full vehicle roster content pass | 14 |

---

## Continuous Requirements (apply every phase, not a one-time gate)

- **Performance:** every phase that adds render/physics/network load is checked against the TDD §13 budget before being called complete, not deferred entirely to Phase 14.
- **TypeScript strictness & shared-type discipline:** no phase introduces a duplicated type between `client`/`server` — if `shared/` needs a new type, it goes there first.
- **Documentation:** ARCHITECTURE.md/TDD are updated when a phase's implementation reveals a decision not yet captured — these documents are living, not archived after Phase 0.
- **No mock gameplay logic:** every phase ships against real data schemas (TDD §4/§5), never hardcoded stand-in values that get "replaced later."

---

## Content Scaling Plan

Launch scope requires 5 tracks (City, Desert, Snow, Mountain, Night City) and a vehicle roster spanning all 4 classes (Sports, Muscle, Super, Hyper — minimum 2 vehicles per class for meaningful garage comparison, 8 total minimum). Phases 3–6 build and validate systems against **one** track and **one** vehicle to control risk; the remaining content is authored in parallel once the pipeline (TDD §10 asset pipeline) is proven, landing fully in Phase 15's content pass (with partial rollout earlier wherever a phase benefits from a second data point — e.g., Phase 8 Garage benefits from ≥2 vehicles to prove the comparison UI isn't hardcoded to one car).

## Explicit Non-Goals (tracked so they aren't silently assumed later)

Matches GDD §12: no database/auth/real-money/mobile-input/voice-chat/skill-based-queue-activation in this roadmap's scope. Architecture supports adding them (ARCHITECTURE.md §6–7, §11) but they are not scheduled phases here.
