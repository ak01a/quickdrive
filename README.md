# Quickdrive 3D

A high-speed 3D arcade traffic-dodging racing game built for the browser using **WebGL2 (GLSL 300 ES)**, **TypeScript / ES2022 Modules**, **HTML5 / CSS3**, and a **100% Procedural Web Audio API + 48 kHz AudioWorklet** synthesizer — with zero external audio, texture, or 3D model assets.

---

## Key Features

### Gameplay, Modes & Progression
- **Story Career Mode (10 Chapters · 40 Missions):** Multi-character voiced story cutscenes (`SpeechSynthesis` + Web Audio vocal formant fallback + radio squelch) with animated 60 FPS canvas story stages, cash rewards, and progressive map/chapter unlocks.
- **Dealership & 3D Tuning Garage:** Interactive 60 FPS WebGL2 3D showroom turntable with click-and-drag 360° orbit, camera presets (`3/4`, `SIDE`, `REAR`, `↻ SPIN`), live custom clearcoat paint, **Hold to Rev** dyno tachometer, and 5-stage upgrades across **Engine**, **Turbo & Gearbox**, **Handling**, **Brakes**, and **Nitrous**.
- **Endless Free Run Studio:** Infinite `C¹`-continuous streaming highway and traffic waves with full customization of Vehicle, 5-axis Upgrades, Track, Time of Day (`Default`, `Dawn`, `Day`, `Sunset`, `Night`), and Traffic Intensity (`Clear`, `Light`, `Medium`, `Heavy`, `Insane`).
- **2-Player Local Split-Screen:** Head-to-head dual-viewport highway duel on one keyboard (`WASD + Space` vs. `Arrow Keys + Enter/Right Shift`).
- **12-Player Multiplayer & Ride-Along Spectating:** Built-in RFC-6455 WebSocket room sync (`/ws`) plus `BroadcastChannel` and local AI rival fallback. Crashing puts you in the passenger seat of a surviving driver with interactive **Horn (`H`)**, **Headlight Flash (`L`)**, and **Windshield Washer/Wipers (`F`)** controls.
- **Instant `<100ms` Restart & Ghost Replays:** Press `R` at any moment to reset back to the grid with zero menu friction. Personal Best ghost holograms and split deltas (`-0.24s`) are persisted in `localStorage`.

### Vehicles & Physics
- **13 Selectable Vehicles (9 Cars + 4 Superbikes):**
  - **Cars:** *Fujiwara AE86 Trueno*, *Kaze Roadster MX*, *Akina S15 Spec-R*, *Efini RX-7 FD3S* (Twin-Rotor), *Godzilla GT-R R34*, *Wangan JZA80*, *Bavaria M3 GTR*, *Corsa V10 Spyder*, *Shiden V12 Hyper*.
  - **Superbikes:** *Yamaha R6 Supersport*, *Ducati Panigale V4R*, *Suzuki Hayabusa 1300*, *Kawasaki Ninja H2R* — featuring realistic counter-steering, gyroscopic roll inertia, lean-angle carving, front-fork brake dive, and power-wheelie pitch.
- **Extreme Speed Differential & Swept Collision:** 150–360+ km/h player speeds weaving through 70–130 km/h randomized multi-lane traffic with turn-signal mergers, swept OBB collision checks, near-miss whoosh callouts, and 3D crash ragdoll ejection + fire & billowing smoke.

### 12 Racing Worlds & 60 Tracks
- **12 Distinct Landscapes:** *Mt. Haruna Sakura Pass*, *Tokyo Wangan Midnight*, *Monument Canyon Arches*, *Cyberpunk Neon Sky-Bridge*, *Abyssal Underwater Tube*, *Aurora Glacier Bridge*, *Volcanic Lava Caldera*, *Orbital Spaceport Causeway*, *Cloud Nine Sky-Ruins*, *Synthwave OutRun Grid*, *Giant Redwood Skywalk*, and *Lunar Crater Moonbase*.
- **60 Tracks (3–6 Lanes):** Mix of pure high-speed straightaways (40% of tracks) and sweeping S-turn canyons/passes (60% of tracks), one-way & two-way oncoming highways, elevation hills, and world-signature road-spanning arches.

### Next-Gen WebGL2 Graphics Pipeline (12 Features)
1. **Procedural Noise:** Seamless 256×256 periodic 5-octave Perlin-FBM + dual-scale Worley/Voronoi cellular textures + analytical GLSL FBM sky clouds, aurora, magma, puddles, and mist.
2. **Normal Mapping:** Sobel tangent-space normal maps with cotangent-frame TBN on highway asphalt, dual-wave normal layers on ocean water, and dominant-axis projection on 3D structures & metallic paint.
3. **Roughness Map:** Microsurface roughness maps driving a Trowbridge-Reitz GGX microfacet BRDF + dual-layer automotive clearcoat, modulated by tire wear and rain puddles.
4. **Ambient Occlusion:** 8-direction horizon cavity AO maps, curb crevice AO, curvature AO, specular occlusion, and soft elliptical under-chassis contact AO decals.
5. **Soft Directional Shadows:** Texel-snapped 1536×1536 orthographic `sampler2DShadow` map with normal-offset slope bias and Interleaved-Gradient-Noise rotated Vogel-disk PCF.
6. **Subsurface Scattering:** Wrapped diffuse terminator and backlit translucency on Sakura foliage, Pine/Sequoia canopies, Glacier ice spires, underwater kelp, marble arches, and ocean wave crests.
7. **Planar Reflection:** Real-time mirrored-camera FBO projective reflections with normal ripples on wet roads/water, plus stencil-masked turntable floor reflections in the 3D Garage.
8. **Water Caustics:** Animated dual-layer Voronoi optical caustics with subtle R/G/B chromatic dispersion in *Abyssal Underwater Tube* and coastal/polar oceans.
9. **Fresnel Rim Light:** Physically-based Schlick grazing-angle silhouette rim lighting modulated by sun backlight, sky hemisphere, and neon road bounce.
10. **Volumetric Fog:** Jittered 3D raymarched FBM height fog with shadow-map lookups for crepuscular god-rays, Henyey-Greenstein Mie phase, and 3D volumetric headlight cones.
11. **Emissive Bloom:** Linear HDR (`RGBA16F`) MSAA scene capture with soft-knee prefilter and a 3-mip Dual-Kawase downsample + 9-tap tent upsample bloom pyramid.
12. **ACES Filmic Tone Mapping:** Stephen Hill ACES RRT + ODT matrix fit and linear-to-sRGB output encoding across 1P, 2P Split-Screen, Cockpit, and Garage Showroom.

---

## Quick Start (Run Locally)

### Option A — Zero-Dependency Python Dev + Multiplayer Server (Recommended)
Requires only Python 3.10+ (automatically compiles `src/*.ts -> dist/*.js` and hosts HTTP + 12-player WebSocket `/ws`):

```powershell
python server.py
```

Open **`http://localhost:8080`** in Chrome, Edge, or Firefox.

### Option B — Compile Static ES Modules Only
```powershell
python tools/build_ts.py
python -m http.server -d dist 8080
```

### Option C — Vite + TypeScript Toolchain (if Node.js is installed)
```bash
npm install
npm run dev
```

---

## Controls & Keybindings

| Input | Action |
| :--- | :--- |
| **`A` / `D`** or **`Left` / `Right`** | Steer across highway lanes *(2P: P1 uses `A`/`D`, P2 uses `Left`/`Right`)* |
| **`W` / `Up`** (or Auto-Throttle) | Accelerate *(2P: P1 `W`, P2 `Up`)* |
| **`S` / `Down`** | Brake *(skid marks, rotor heat glow & brake audio)* |
| **`Space` / `Left Shift`** | Nitro Boost *(2P: P1 `Space`, P2 `Enter`/`Right Shift`)* |
| **`R`** (or Click Crash Card) | **Instant `<100ms` Restart** |
| **`C`** | Toggle **First-Person Cockpit** vs. **Third-Person Chase Cam** |
| **`H`** | Honk Dual-Tone Horn *(Driver & Ride-Along Spectator)* |
| **`L`** | Toggle / Flash 3D Headlights *(Driver & Spectator)* |
| **`F`** | Spray Windshield Washer & Sweep Wipers *(Driver & Spectator)* |
| **`[` / `]`** *(Spectating)* | Switch surviving driver in Passenger Ride-Along Mode |
| **`Esc` / `P`** | Pause / Back |
| **`Enter`** *(Finish Screen)* | Advance to Next Track / Mission |

- **Mouse Steering:** Configurable in **Settings** for direct cursor-to-steer or **Pointer-Lock** relative steering (`Left Click` = Throttle, `Right Click` = Nitro).
- **Gamepad / Racing Wheel:** Native Browser Gamepad API support with configurable sensitivity and deadzone curves.

---

## Architecture & Module Layout

```text
Quickdrive/
├── index.html                      # Entrypoint canvas & UI root
├── styles.css                      # Dark-arcade glassmorphic HUD & menus
├── server.py                       # Zero-dep HTTP + TS compiler + 12-player WebSocket server
├── tools/build_ts.py               # Token-accurate TypeScript -> ES2022 compiler
├── dist/                           # Precompiled ES2022 modules ready for static serving
├── package.json / tsconfig.json / vite.config.ts
└── src/
    ├── main.ts                     # Master game state machine, 1P/2P director & crash VFX
    ├── engine/
    │   ├── GameLoop.ts             # High-FPS rAF loop & rolling FPS counter
    │   ├── InputManager.ts         # Unified Keyboard, 2P Split, Mouse & Gamepad manager
    │   ├── AudioEngine.ts          # 48 kHz AudioWorklet engine synth, Doppler, brakes & voice
    │   ├── SeededRandom.ts         # Deterministic Mulberry32 PRNG & stateless hashes
    │   ├── Math3D.ts               # Zero-GC Float32Array matrix, ortho & projection math
    │   ├── ProceduralTextures.ts   # Seamless 256x256 Perlin-FBM, Worley, Normal, Roughness & AO maps
    │   ├── Shaders.ts              # GLSL 300 ES Sky, PBR World, Shadows, Bloom & ACES shaders
    │   ├── MeshBuilder.ts          # Procedural 3D cars, superbikes, cockpits, traffic & landmarks
    │   └── Renderer3D.ts           # WebGL2 MSAA HDR renderer, shadow/planar passes & bloom pyramid
    ├── world/
    │   ├── BiomeThemes.ts          # 12 creative worlds, time-of-day overrides & water/fog params
    │   ├── TrackCatalog.ts         # 60 tracks (3-6 lanes, straightaways & sweeping S-turns)
    │   ├── TrackGenerator.ts       # O(1) 3D spline road, endless streaming & clearance-checked props
    │   ├── TrafficManager.ts       # Randomized/seeded pooled AI traffic & turn-signal mergers
    │   └── CollisionSystem.ts      # Swept SAT OBB collision & near-miss detection
    ├── entities/
    │   ├── CarCatalog.ts           # 9 Cars + 4 Superbikes, stats, pricing & 5-stage upgrades
    │   ├── PlayerCar.ts            # Car/bike physics, optical tail-lamp streaks, skid & nitro VFX
    │   ├── GhostCar.ts             # Personal Best ghost recorder, hologram & split delta
    │   └── TrafficVehicle.ts       # Pooled AI vehicle entity & dimensions
    ├── network/
    │   ├── MultiplayerClient.ts    # 12-player WebSocket + BroadcastChannel + Bot sync
    │   ├── LocalRivalSimulator.ts  # Up to 11 traffic-dodging AI rivals
    │   └── SpectateManager.ts      # Right-seat Passenger Ride-Along & H/L/F interactions
    └── ui/
        ├── CareerData.ts           # 10 Story Chapters, 41 voiced cutscene beats & 40 Missions
        ├── CareerStoryStage.ts     # 60 FPS animated story cutscene canvas stage
        ├── GarageShowroom3D.ts     # Interactive WebGL2 3D Garage turntable w/ planar floor mirror
        ├── Persistence.ts          # LocalStorage cash, garage ownership, upgrades, PBs & settings
        ├── HUD.ts                  # Minimalist 1P/2P HUD, dial tachometer & rival nameplates
        └── Menus.ts                # Main Menu, Career, Endless Studio, 3D Garage, Lobby & Settings
```
