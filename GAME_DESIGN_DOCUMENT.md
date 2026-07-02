# Game Design Document (GDD)

**Project Codename:** Multi-Car
**Genre:** Arcade Racing (Competitive, Multiplayer-first)
**Platform:** Web Browser (Desktop primary, mid-range GPU target)
**Inspiration:** Asphalt, Need For Speed (arcade era), Trackmania, Burnout
**Document Status:** Living document — updated every phase

---

## 1. Vision Statement

Multi-Car is a fast, responsive, visually striking arcade racer playable instantly in a browser. It combines Trackmania's tight, skill-expressive handling with Asphalt's spectacle (nitro, drift, takedown-adjacent collisions) and Burnout's sense of speed and impact. The game must feel premium from the first five seconds — main menu, garage, and race intro included — not just "functional."

Core promise to the player: **every race is decided by skill (racing line, drift timing, nitro management), not by lag, luck, or a pay-wall.**

---

## 2. Pillars

1. **Speed Fantasy** — Motion blur, camera shake, FOV kick, audio layering, and particle density must all sell velocity. If it doesn't feel fast at 100 km/h in-game, the sensation is broken, not the number.
2. **Fair, Authoritative Competition** — The server is the single source of truth for race results. No client can win a race the server didn't validate.
3. **Instant Accessibility, Deep Mastery** — Anyone can finish a lap in 30 seconds of play. Mastering drift-chaining, nitro economy, and shortcut routing takes hours.
4. **Visual Craft** — PBR materials, HDR lighting, and considered art direction per track biome. No placeholder geometry ships to a milestone demo.
5. **Modular, Data-Driven Content** — Cars, tracks, and game modes are content, not code. A designer should be able to add a car via a data file and asset drop, not a PR that touches physics code.

---

## 3. Core Gameplay Loop

```
Main Menu → Mode Select → Garage (pick/tune car) → Room/Matchmaking (MP) or AI Setup (SP)
     → Countdown → Race → Live HUD/Position updates → Finish → Results/Rewards
     → Return to Garage/Menu (progression applied)
```

Session loop target: a returning player should be able to go from menu to race start in under 15 seconds.

---

## 4. Controls & Feel

- **Input devices:** Keyboard (WASD/Arrows), Gamepad (preferred for analog throttle/steering), future: touch (mobile is out of scope for v1 but input abstraction must not preclude it).
- **Core inputs:** Throttle, Brake/Reverse, Steer (analog), Handbrake (drift initiate), Nitro, Look-back, Camera cycle, Reset-to-track (anti-stuck).
- **Feel targets:**
  - Steering response must be near-instant (input latency budget: <50ms client-perceived, see TDD).
  - Drift must be readable and controllable, not a coin-flip — grip loss and regain follow a deterministic curve (see Physics System, TDD §6).
  - Nitro must have a distinct visual/audio "kick" (FOV punch, particle trail intensification, engine pitch shift).

---

## 5. Vehicle System (Design Layer)

Vehicles are grouped into **Classes**, each with a distinct handling identity:

| Class | Identity | Weight | Top Speed | Accel | Handling | Drift Style |
|---|---|---|---|---|---|---|
| Sports | Balanced all-rounder, learning class | Medium | Medium | Medium-High | High | Loose, forgiving |
| Muscle | High power, low finesse | High | Medium-High | High (linear) | Low-Medium | Heavy, momentum-based |
| Super | High-skill ceiling | Medium-Low | High | High | Medium | Precise, snappy |
| Hyper | Endgame, hardest to master | Low-Medium | Highest | Very High | Medium-Low (twitchy at speed) | High-risk/high-reward |

Every vehicle definition (see TDD §4 for schema) drives: acceleration curve, top speed, mass, grip coefficients per surface, drift entry/exit thresholds, nitro capacity/regen rate, and visual/audio rig bindings. **No vehicle-specific code branches** — a new car is a new data record + asset bundle.

### 5.1 Progression Gating
Cars are unlocked via Player Level (see §9) or Coins (soft currency). No pay-to-win stat boosts in v1 — cosmetics are the only real-money-adjacent hook, and even that is not implemented until a monetization phase is explicitly scoped (not part of this build).

---

## 6. Garage System

- **Showroom:** turntable-style interactive 3D preview, HDR studio lighting rig, orbit camera.
- **Selection:** class filter, stat comparison (radar chart: Speed/Accel/Handling/Nitro/Drift), lock state with unlock condition shown.
- **Customization:**
  - Paint (solid, metallic, matte, livery presets — later: custom livery editor)
  - Wheels (rim style, size affects nothing mechanically in v1 to avoid stat-via-cosmetic exploits — purely visual)
  - Decals (decal slots on predefined UV zones)
  - Neon underglow (color + on/off, cosmetic only)
  - License plates (text, sanitized/filtered when multiplayer-visible)
- Customization data is stored per-vehicle-instance in the player profile (architecture supports this even before persistence backend exists — see ARCHITECTURE.md).

---

## 7. Track System

**Launch Biomes (5):** City, Desert, Snow, Mountain, Night City.

Each track is defined by:
- A **route graph** (checkpoints + branching shortcut segments), not just a single spline — enables multiple routes and shortcuts without new systems per track.
- **Checkpoint volumes** for lap/progress validation (server-authoritative).
- **Boundary volumes** (soft — visual/physical deterrent; hard — instant reset-to-track) to prevent shortcut exploits outside intended geometry.
- **Prop layers** separated from collision geometry (visual detail meshes never affect physics directly — see TDD §5).

Track difficulty/character varies by biome:
- **City:** tight corners, traffic-width roads, technical.
- **Desert:** long sightlines, high-speed sweepers, jumps.
- **Snow:** low grip, requires drift mastery, tighter margin for error.
- **Mountain:** elevation change, blind crests, camber.
- **Night City:** City layout philosophy + dynamic lighting/neon as a showcase for the lighting pipeline.

---

## 8. Game Modes

All modes share the same race loop skeleton (see ARCHITECTURE.md §"Game Mode Framework") and differ only in **rules configuration + win condition + HUD overlay**.

1. **Classic Race** — N laps, standard position-based finish.
2. **Time Trial** — Solo against the clock / ghost data; leaderboard-oriented.
3. **Knockout** — Last place eliminated at each checkpoint interval; shrinking field raises tension.
4. **Nitro Rush** — Nitro pickups scattered on track, regen rate reduced, mode rewards aggressive nitro routing.
5. **Team Race** — 2+ teams, combined position score, team-based HUD (team position, teammate tracker).

New modes are implemented as a **RuleSet module** (see TDD §8) — never by branching the core race loop.

---

## 9. Progression, Ranked, Leaderboards (Design Intent)

Even though persistence isn't implemented in the current build phase, the design must not preclude it:

- **Player Profile:** Username, XP, Level, Coins, per-vehicle stats.
- **Statistics:** Wins, Losses, Fastest Lap (per track/vehicle), Total Races, Total Play Time.
- **Ranks:** Bronze → Silver → Gold → Platinum → Diamond → Master, driven by a hidden MMR (Elo/Glicko-2 candidate — see TDD §11).
- **Leaderboards:** Global, Weekly, Monthly, Fastest Lap — all read-derived views over race-result records, never a separately maintained mutable state (avoids sync bugs).

---

## 10. UI/UX Direction

AAA-mobile/console-menu inspired: dark base UI with high-contrast accent color per context (menu accent ≠ HUD accent, to keep race HUD legible over bright environments). Motion: menus use fast, physical-feeling transitions (150–250ms ease-out), never sluggish fades.

**HUD priorities (legibility over decoration):** Speedometer, Nitro meter, Minimap w/ opponent blips, Position (1st/8th style), Lap counter, Race timer, transient event toasts (overtake, lap complete, final lap warning).

---

## 11. Audio Direction

Layered engine audio (RPM-driven blend, not a single pitched loop), tire screech tied to slip-angle magnitude (not just "is drifting" boolean), nitro whoosh + engine pitch ramp, collision impact tied to impact energy, UI audio kept minimal/tactile, music: high-energy electronic/hybrid, ducked during countdown callouts.

---

## 12. Non-Goals for Current Build Phase

Explicitly out of scope until later phases are reached (documented, not forgotten):
- Persistent database / accounts / auth
- Real-money transactions
- Mobile/touch input
- Voice chat
- Server-side matchmaking skill-based queues (architecture ready, not activated)

---

## 13. Success Criteria for "Feels Premium"

- 60 FPS sustained on mid-range hardware (see TDD §13 perf budget) during 8-car races with full VFX.
- Input-to-screen response indistinguishable from a native app in blind testing.
- A player with zero instructions can complete one lap and understand their position/lap/nitro state without reading a manual.
