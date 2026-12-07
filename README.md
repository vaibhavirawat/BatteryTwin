# BatteryTwin — Predictive Battery Intelligence

> **Your Battery's Future, Predicted.**

BatteryTwin is a mobile **battery digital twin**. Instead of warning you when the battery is already low, it simulates your *upcoming* workload minute by minute and answers one question:

**"Can this phone complete what I need to do before I reach my next charger?"**

If the answer is no, it tells you which changes would make the plan fit, how much battery each one is estimated to save, and what each one costs you.

---

## Problem statement

Battery management on phones today is **reactive**. The phone notices that the battery is low and then reacts, usually with a warning or Low Power Mode. It doesn't reason about the *sequence of future activities* (navigation, then camera, then video recording) that will drain the battery before the user's next charging opportunity.

## Proposed solution

A **Battery Digital Twin** that:

1. **Monitors** real device telemetry: battery level, charging state, Low Power Mode, network type and device model.
2. **Models** each activity's energy use as hardware components (screen, compute, radio, sensors), plus a single shared background drain.
3. **Simulates** a planned workload minute by minute, from the current or a demo battery level, including optional charging windows.
4. **Forecasts** the battery curve, the exact moment the user's reserve is crossed, when the battery would run out, and which tasks complete.
5. **Optimizes** by applying recommendations in order of least inconvenience until the plan fits, then re-simulating with the same engine.
6. **Compares** the baseline (no changes) against the BatteryTwin optimized plan, side by side, with a chart.
7. **Learns** by gently calibrating the model from real unplugged drain, using bounded and conservative updates.

---

## Screenshots

| Dashboard | Dashboard (2) | Plan | Plan (2) |
|---|---|---|---|
| <img src="docs/screenshots/dashboard1.PNG" alt="Dashboard" width="200"> | <img src="docs/screenshots/dashboard2.PNG" alt="Dashboard (2)" width="200"> | <img src="docs/screenshots/planner.PNG" alt="Plan" width="200"> | <img src="docs/screenshots/planner2.PNG" alt="Plan (2)" width="200"> |

| Plan (3) | Plan (4) | Forecast | Recommendations |
|---|---|---|---|
| <img src="docs/screenshots/planner3.PNG" alt="Plan (3)" width="200"> | <img src="docs/screenshots/planner4.PNG" alt="Plan (4)" width="200"> | <img src="docs/screenshots/forecast.PNG" alt="Forecast" width="200"> | <img src="docs/screenshots/recommendations1.PNG" alt="Recommendations" width="200"> |

| Recommendations (2) | Recommendations (3) | History | History (2) |
|---|---|---|---|
| <img src="docs/screenshots/recommendations2.PNG" alt="Recommendations (2)" width="200"> | <img src="docs/screenshots/recommendations3.PNG" alt="Recommendations (3)" width="200"> | <img src="docs/screenshots/history1.PNG" alt="History" width="200"> | <img src="docs/screenshots/history2.PNG" alt="History (2)" width="200"> |

---

## Key features

| Feature | What it does | Data type |
|---|---|---|
| Battery dashboard | Battery %, charging state, Low Power Mode, network, device model, risk level | **LIVE** |
| Drain trend | Real %/h from saved unplugged readings (needs ≥3 readings, ≥15 min, ≥2% drop) | **MEASURED** |
| Estimated endurance | Hours left at the measured trend, or at a documented default | **ESTIMATED** |
| Future task planner | 10 activities with duration, order, priority, brightness, network, reserve and a charging opportunity | User input |
| Digital twin engine | Minute-by-minute forecast, reserve crossing, depletion time, task completion | **ESTIMATED** |
| Smart optimization | Explainable recommendations with reason, affected tasks, estimated saving and trade-off | **ESTIMATED / SIMULATED** |
| Baseline vs optimized | Same workload and same assumptions, with only the listed changes applied | **ESTIMATED** |
| Demo mode | Reproducible scenario: 35% start; navigation 45 min → camera 15 → video 30; no charging | **SIMULATED** inputs |
| History and routine | History (2); most-planned activities as quick suggestions | Stored locally |
| Adaptive calibration | Bounded scaling of the model from real drain, plus a labelled synthetic demo | **MEASURED / SIMULATED** |

Every number in the app carries a **LIVE / MEASURED / ESTIMATED / SIMULATED** tag, so real and modelled values are never confused.

---

## Technology stack

| Layer | Choice | Why |
|---|---|---|
| Platform | iOS and Android (tested on iPhone 17 via Expo Go) | One codebase for both |
| Framework | React Native 0.88 + **Expo SDK 58**, React 19 | Fast iteration on a real phone, official device APIs |
| Language | **TypeScript 6** (strict) | Type-safe models and engine |
| Navigation | **Expo Router** (file-based tabs) | Screens are just files in `src/app/` |
| Device APIs | `expo-battery`, `expo-network`, `expo-device` | Real battery, power, network and device telemetry |
| Storage | `@react-native-async-storage/async-storage` | On-device persistence; no server |
| Charts | `react-native-svg` | Lightweight, fully custom forecast chart |
| Prediction | Local TypeScript engine | Transparent, explainable, works offline |
| Testing | Jest 30 + `jest-expo` | 31 unit tests across 4 suites |
| Quality | ESLint (`expo lint`), `expo-doctor` | Static checks and dependency health |
| Build | Expo Go for development; EAS Build for an Android APK | No local Android Studio needed |

**Backend and APIs:** none. All computation runs on the device; no external or AI APIs are called.
**Database:** AsyncStorage (key-value, on device).
**Authentication:** none. The MVP uses a **local guest profile** and all data stays on the phone.

---

## Architecture

```mermaid
flowchart TD
    subgraph Device["Phone (Expo / React Native)"]
        APIs["expo-battery · expo-network · expo-device"]
        BS["batteryService<br/>telemetry, trend, risk"]
        UI["Screens: Dashboard · Plan · Forecast · History"]
        CTX["PlanContext<br/>shared plan + mode + calibration"]
        PE["predictionEngine<br/>minute-by-minute digital twin"]
        OE["optimizationEngine<br/>greedy recommendations"]
        CS["calibrationService<br/>bounded model scaling"]
        SS["storageService"]
        DB[("AsyncStorage")]
        CFG["energyProfiles.ts<br/>all model assumptions"]
    end

    APIs --> BS --> UI
    UI <--> CTX
    CTX --> PE
    CTX --> OE --> PE
    CFG --> PE
    BS --> SS
    CS --> CTX
    SS <--> DB
    CTX <--> SS
```

**Data flow:** telemetry → `batteryService` → Dashboard, and readings are saved through `storageService`. The Plan screen edits the shared plan in `PlanContext`. `predictionEngine` simulates the baseline, `optimizationEngine` applies recommendations and re-simulates, and the Forecast screen shows both. Saved readings feed `calibrationService`, which scales future live forecasts.

UI, device APIs, storage and prediction logic live in separate files. The engines are pure TypeScript functions, so they can be unit-tested without a phone.

---

## Prediction methodology

BatteryTwin uses a **transparent, rule-based energy model**. It is **not** a trained machine-learning model. All numbers are **illustrative assumptions** stored in [`src/constants/energyProfiles.ts`](src/constants/energyProfiles.ts).

For every simulated minute (units: % of battery per minute):

```
screen     = profile.screen  × brightness factor (low 0.6 / medium 1.0 / high 1.6) × LPM 0.9
compute    = profile.compute × LPM 0.8
radio      = profile.radio   × network factor (Wi-Fi 0.7 / good 1.0 / weak 1.8 / offline 0)
sensors    = profile.sensors
background = 0.02 × LPM 0.7 × limited-sync 0.75        ← counted ONCE per minute (no double counting)
drain      = (screen + compute + radio + sensors + background) × calibration factor
battery(t+1) = clamp(battery(t) − drain + charge, 0, 100)
```

The engine interpolates the exact minute the reserve is crossed or the battery reaches 0%. It never produces negative battery or charges above 100%. It also sanitizes all inputs: NaN, negative durations and out-of-range battery values.

### Worked example (also a unit test)

Navigation, medium brightness, good signal, starting at 50%:
`0.12 + 0.06 + 0.06 + 0.08 + 0.02 = 0.34 %/min` → 60 min uses **20.4%** → ends at **29.6%**.

### Demo scenario results (computed by the engine)

Start 35%, 5% reserve, high brightness, no charging. Navigation 45 min → camera 15 min → 4K video 30 min.

| | Baseline | BatteryTwin optimized |
|---|---|---|
| Energy needed | 44.9% | 27.1% |
| Battery at end | 0% (runs out at **75 min**) | **7.9%** |
| 5% reserve | crossed at 66 min | kept |
| Tasks completed | 2 / 3 | 3 / 3 |

Recommendations applied, in order: lower brightness to medium (−6.5%), limit background sync (−0.5%), offline maps (−2.4%), Low Power Mode (−3.9%), record 1080p instead of 4K (−4.5%). **Total: 17.7%.** Savings are measured as the reduction in the plan's energy need, so *baseline need − savings = optimized need* holds exactly, and a test checks it.

**Baseline definition:** the same workload without BatteryTwin's recommendations. It is **not** a measurement of iOS or Android battery management.

### Optimization

Candidates are tried from least to most inconvenient: brightness → background sync → offline maps → Wi-Fi instead of a weak signal → Low Power Mode → lower video resolution → postpone low-priority tasks. Each one is applied only if it is relevant and actually saves energy, and the engine stops as soon as the plan fits (all tasks complete and the reserve is kept). If the plan still doesn't fit, it finds the shortest charging top-up in 5-minute steps. Each recommendation is labelled **"you change this"**, because iOS does not let apps change system settings, or **"plan change · simulated"**.

### Adaptive calibration (bounded heuristic)

```
ratio      = observed unplugged drain (%/h) ÷ 10 %/h reference
proposed   = factor + 0.2 × (ratio − factor)
step       = limited to ±0.1 per update; factor kept within 0.7 … 1.4
```

Charging readings are never used, each reading is used once, and nothing changes without enough data. Demo mode always uses factor 1, so it stays reproducible. A clearly labelled **synthetic** dataset shows the behaviour: factor 1.000 → 1.080 → 1.131 → 1.165.

---

## Project structure

```
BatteryTwin/
├── src/
│   ├── app/                 # Screens (Expo Router): _layout, index (Dashboard), planner, forecast, history
│   ├── components/          # BatteryCard, ForecastChart, TaskCard, RecommendationCard, …
│   ├── constants/           # energyProfiles (model assumptions), demoScenario, theme
│   ├── context/             # PlanContext (shared plan state)
│   ├── services/            # batteryService, predictionEngine, optimizationEngine,
│   │                        # calibrationService, historyService, planService, storageService
│   ├── types/               # Shared TypeScript types
│   └── utils/               # Formatting helpers
├── tests/                   # 31 Jest unit tests (4 suites)
├── docs/screenshots/
├── app.json · eas.json · package.json · tsconfig.json · eslint.config.js
└── README.md
```

---

## Getting started

**Prerequisites:** Node.js 22.13+, 24.3+ or 26+ (even-numbered releases); Git; the **Expo Go** app (SDK 58) on your phone.

```bash
git clone https://github.com/vaibhavirawat/BatteryTwin.git
cd BatteryTwin
npm install
npx expo start
```

Scan the QR code with the iPhone Camera app (or with Expo Go on Android). The phone and computer must be on the same Wi-Fi, or use `npx expo start --tunnel`.

**Try the demo:** Plan → *Demo scenario* → *See forecast & optimization*.

### Quality checks

```bash
npx tsc --noEmit     # type check
npm test             # 31 unit tests
npx expo lint        # ESLint
npx expo-doctor      # dependency health
```

### Android APK (EAS Build)

```bash
npx eas-cli@latest login
npx eas-cli@latest build -p android --profile preview
```

---

## Testing

| Suite | Covers |
|---|---|
| `predictionEngine.test.ts` (15) | Hand-calculated example, sequencing, never below 0%, exact reserve crossing, empty plan, zero/negative durations, 0% start, invalid input, charging cap at 100%, energy conservation, demo baseline failure |
| `optimizationEngine.test.ts` (7) | Demo recommendations and order, savings consistency, identical workloads, no-op for plans that already fit, postpone and charging fallbacks, empty plan |
| `calibrationService.test.ts` (7) | Insufficient data, charging ignored, bounded step size, no reuse of readings, overall bounds, synthetic demo, routine suggestions |
| `planService.test.ts` (2) | Adding, updating, moving and removing tasks without mutation |

Verified on 7 Dec 2026: **31/31 tests passing**, `expo-doctor` **20/20 checks passed**, and the app running on a physical **iPhone 17** via Expo Go.

---

## Device capabilities and limitations

- **Used:** battery level, battery state, Low Power Mode (`expo-battery`); network type and connectivity (`expo-network`); model, OS and physical vs simulator (`expo-device`).
- **Not available in Expo**, and therefore **modelled, not measured**: per-app battery use, CPU/GPU utilization, signal strength and sensor power.
- The iOS Simulator reports no battery data; the app shows a clear fallback.
- The energy profiles are **illustrative assumptions** that have not been validated against hardware measurements.
- Recommendations are advice. The app does **not** change system settings or other apps, because iOS does not allow it.
- Starting below the reserve (or at 0%) is always flagged as "does not fit". This is a deliberately conservative choice.

## Future scope

- A native Android module (BatteryManager, per-app usage stats) to replace modelled values with measured ones.
- Calibration per activity profile, and a learned model trained on collected (consented) data.
- Calendar integration to detect upcoming tasks and charging opportunities automatically.
- Supported device actions where the OS allows them (e.g. Android brightness with permission).
- Optional cloud sync with real authentication.

---

*Built for a hackathon in the App Development category. All values in the app are clearly labelled as live, measured, estimated or simulated.*
