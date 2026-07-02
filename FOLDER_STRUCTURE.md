# Folder Structure

Physical layout implementing the module boundaries in ARCHITECTURE.md. npm workspaces monorepo, three packages.

```
multi-car/
├── ARCHITECTURE.md
├── ROADMAP.md
├── MILESTONES.md
├── GAME_DESIGN_DOCUMENT.md
├── TECHNICAL_DESIGN_DOCUMENT.md
├── FOLDER_STRUCTURE.md
├── package.json                  # npm workspaces root
├── tsconfig.base.json             # shared strict TS config, extended by each package
├── .editorconfig
├── .gitignore
│
├── shared/                        # @multi-car/shared — pure types & logic, zero rendering/network deps
│   ├── package.json
│   ├── tsconfig.json
│   └── src/
│       ├── constants/
│       │   ├── physics.ts         # fixed dt, gravity, tick rates — must match client & server
│       │   └── network.ts         # broadcast rate, reconciliation window, etc.
│       ├── schemas/
│       │   ├── vehicle.schema.ts  # zod schema + VehicleDefinition type
│       │   ├── track.schema.ts    # zod schema + TrackDefinition type
│       │   └── profile.schema.ts  # PlayerProfile, stats, rank shapes
│       ├── rules/
│       │   ├── RuleSet.ts         # interface (TDD §8)
│       │   └── modeRegistry.ts    # id -> RuleSet factory
│       ├── validation/
│       │   └── checkpointOrder.ts # pure function: is this crossing sequence legal for a route graph
│       ├── net/
│       │   └── messages.ts        # typed client<->server message contracts
│       └── math/
│           └── mmr.ts             # Glicko-2 helpers (TDD §11)
│
├── client/                        # @multi-car/client — Vite + React + R3F app
│   ├── package.json
│   ├── tsconfig.json
│   ├── vite.config.ts
│   ├── index.html
│   ├── public/
│   │   └── assets/                # see content/ pipeline notes below; static served bundles
│   └── src/
│       ├── main.tsx
│       ├── App.tsx
│       ├── app/                   # routing, top-level providers
│       │   ├── routes/            # MainMenu, Garage, Multiplayer, Matchmaking, Profile, Settings, Leaderboards, Race
│       │   └── providers/         # AudioProvider, SettingsProvider, NetworkProvider
│       ├── scene/                 # R3F components, imperative per-frame mutation only
│       │   ├── vehicle/
│       │   │   ├── VehicleRig.tsx
│       │   │   ├── WheelController.ts
│       │   │   └── CameraRig.tsx       # Chase/Hood/Bumper/Cinematic strategies (Phase 2)
│       │   ├── track/
│       │   │   ├── TrackRenderer.tsx
│       │   │   ├── SectorStreamer.tsx  # camera-distance prop streaming scaffold (Phase 2)
│       │   │   └── GrayboxLoop.tsx     # Phase 2 rendering-proof only; removed once TrackRenderer/TrackDefinition content lands in Phase 5
│       │   ├── props/
│       │   │   └── TestProp.tsx        # Phase 2 multi-LOD proof prop; removed once real props exist
│       │   ├── effects/
│       │   │   ├── PostProcessingStack.tsx  # Bloom + ToneMapping (Phase 2); motion blur added Phase 12
│       │   │   ├── TireSmokeEmitter.tsx
│       │   │   ├── NitroTrailEmitter.tsx
│       │   │   ├── CollisionSparkEmitter.tsx
│       │   │   └── weather/ (RainSystem.tsx, SnowSystem.tsx)
│       │   └── environment/
│       │       ├── EnvironmentLighting.tsx  # HDRI/IBL + sun light (Phase 2)
│       │       └── DayNightCycle.tsx
│       ├── sim/                   # client-local Rapier prediction world
│       │   ├── PredictionWorld.ts
│       │   └── reconciliation.ts
│       ├── net/                   # Colyseus client wrapper
│       │   ├── connection.ts
│       │   ├── roomClient.ts
│       │   └── inputSender.ts
│       ├── state/                 # 3-tier state layer (ARCHITECTURE.md §5)
│       │   ├── raceStore.ts       # discrete gameplay state (positions, laps, phase)
│       │   └── sessionStore.ts    # app/session state
│       ├── ui/
│       │   ├── menus/ (MainMenu, Garage, Multiplayer, Matchmaking, Profile, Settings, Leaderboards)
│       │   ├── hud/ (Speedometer, NitroMeter, Minimap, PositionIndicator, LapCounter, RaceTimer)
│       │   └── common/            # shared buttons, panels, design-system primitives
│       ├── content/                # vehicle/track content manifests + loaders
│       │   ├── vehicles/ (manifest.ts, definitions/*.ts)
│       │   ├── tracks/ (manifest.ts, definitions/*.ts)
│       │   └── loaders/ (gltfLoader.ts, textureLoader.ts)
│       └── audio/
│           ├── AudioManager.ts
│           └── buses.ts
│
├── server/                        # @multi-car/server — Colyseus + Node app
│   ├── package.json
│   ├── tsconfig.json
│   └── src/
│       ├── index.ts               # boot: read env config, start Colyseus server
│       ├── config.ts              # typed config from env vars (ARCHITECTURE.md §7)
│       ├── rooms/
│       │   └── RaceRoom.ts        # mode-agnostic lifecycle (Lobby->Countdown->Racing->Results)
│       ├── sim/
│       │   ├── AuthoritativeWorld.ts  # headless Rapier, fixed tick
│       │   └── vehicleState.schema.ts # Colyseus Schema for state sync
│       ├── rules/
│       │   ├── ClassicRaceRuleSet.ts
│       │   ├── TimeTrialRuleSet.ts
│       │   ├── KnockoutRuleSet.ts
│       │   ├── NitroRushRuleSet.ts
│       │   └── TeamRaceRuleSet.ts
│       ├── validation/
│       │   ├── inputPlausibility.ts
│       │   └── displacementCheck.ts
│       ├── matchmaking/
│       │   ├── MatchmakingService.ts
│       │   └── roomCode.ts
│       ├── ai/
│       │   ├── BotController.ts
│       │   ├── racingLine.ts
│       │   └── difficultyProfiles.ts
│       └── persistence/
│           ├── ProfileRepository.ts       # interface
│           └── InMemoryProfileRepository.ts
│
├── assets-source/                  # raw authored/licensed source assets (Blender .blend, high-res source textures)
│   ├── vehicles/
│   ├── tracks/
│   └── hdri/
│
└── tools/                          # build-time asset pipeline scripts (compression, LOD generation, manifest sync)
    ├── compressTextures.ts
    ├── generateLODs.ts
    └── syncContentManifest.ts
```

## Notes

- `shared/` has no dependency on `client/` or `server/`; both depend on it. This is enforced by workspace `package.json` dependency declarations, not just convention.
- `assets-source/` holds pre-processed authoring files and is **not** shipped to the browser — `tools/` scripts process it into the compressed, LOD'd, manifest-registered bundles that land under `client/public/assets/` (or a future CDN origin, without path assumptions baked into gameplay code — see ARCHITECTURE.md §10).
- Test files live alongside source (`*.test.ts` co-located) per package, favoring proximity over a separate top-level `tests/` tree — this keeps `shared/` pure-logic tests trivially runnable without a browser or server harness.
- This structure is created incrementally starting in Phase 1 (Project Setup) — Phase 0 produces no code, only these six documents.
