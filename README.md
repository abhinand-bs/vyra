<div align="center">

# V Y R A

**A flight line, six camera angles and a missing tool. Where would you look next?**

<img width="820" src="public/hero0.png" alt="Aster 900, one of four interactive aircraft in the VYRA hangar">

**120 aircraft** · **6 Indian stations** · **360 inspection bays** · **18,432 trials per policy**

[Run locally](#run-locally) · [Demo](#the-90-second-demo) · [Experiment](#does-the-camera-policy-matter) · [Integrations](#integrations) · [Methods](docs/METHODS.md)

</div>

VYRA is a full-stack training simulator for aircraft maintenance teams. A virtual camera searches for a small object hidden behind obstructions. Every unsuccessful capture changes what the planner believes and which angle it recommends next. A finding on one aircraft can trigger a comparison across its fleet, change the review queue and move work between teams.

The question behind this project came from a [real tool-control occurrence investigated by the ATSB](https://www.atsb.gov.au/news/2024/tool-left-a380-engine-highlights-importance-tool-control). A photograph of an empty-looking space can leave a lot unseen. VYRA lets a trainee ask exactly which locations the camera could have missed.

> **Training simulator only.** The fleet, object placements, cameras, signal returns and staffing times are synthetic. No outcome grants maintenance approval or flight clearance. Use only fictional data.

## [Launch the live simulator](https://vyra-hangar.onrender.com/)

The public Render demo uses a temporary, isolated cookie session. It serves a fictional fleet without operator credentials or access to Supabase, n8n or Ollama. The session expires after 60 minutes of inactivity or earlier if the service restarts or reaches its session limit. Export any results you want to keep. The demo starts from [cloud.py](cloud.py) and exposes a versioned health probe at [/healthz](https://vyra-hangar.onrender.com/healthz).

**Try the engine lab.** Separate the inlet, fan, compressor, combustor, turbine and nozzle. Select any numbered stage to learn what it does. Switch between progressive wear and sensor offset, then adjust the exercise threshold. The engine is a generic teaching model, shared across all four aircraft. The rotation and airflow effects are schematic.

The [vibration model](trend.py) fits an ordinary least-squares line to the last 12–16 readings and reports the first crossing in a 20-cycle window. You can load a single column of 12–100 fictional readings in mm/s with no header. The chart sends only the parsed numbers and exercise settings to the server. It does not retain them. The trend is a teaching aid and has no field validation.

## Run locally

Use Python 3.10 or newer and a recent WebGL 2 browser. The Python server uses the standard library. Three.js, fonts and aircraft renders ship in the repository. The default session runs offline.

**Windows** — Extract the ZIP first, then double-click `Start-VYRA.cmd`. Keep the terminal open during the demo.

**From source**

```sh
git clone https://github.com/abhinand-bs/vyra.git
cd vyra
python server.py --open
```

Open [127.0.0.1:8790](http://127.0.0.1:8790/) if the browser stays closed. Use `python3` on systems that require it. Set `VYRA_PORT` to change the port. Press Ctrl+C to stop. With session memory, export the activity log before stopping.

## The 90-second demo

1. **Fleet** — Rotate the aircraft and switch from the widebody to the turboprop. Open **View all** to explore the 120 aircraft.
2. **Inspection lab** — Start a new challenge. Pick an empty bay, take one view and run the agents. Inspect the weak sites. A series of misses leaves the search open.
3. **Change the ground truth** — Start another challenge with a target at A2. Run the agents, open the optical evidence and replay the captures. A human must record the training review.
4. **Operations** — Start a batch inspection, select visible aircraft and survey the fleet. Open **Findings** to trace a signal to comparable aircraft. Inspect the two-team schedule in **Shift planner**.
5. **Research** — Compare a fixed sweep with the adaptive policy at low and high lamp power. Open **All 48 experiments** and choose any row to recompute its comparison.
6. **Activity** — Export the event record. The shift plan has a separate download.

## Does the camera policy matter?

| Policy | Located within six captures | Hit rate |
| --- | ---: | ---: |
| Fixed first-six sweep | 14,533 / 18,432 | 78.85% |
| Adaptive planner | 17,558 / 18,432 | 95.26% |

The adaptive policy found **3,025 more simulated objects** across the same placements and sensor draws. It scored higher in all 48 configurations. The difference is **16.41 percentage points** in this particular simulator.

Four airframes × three bays × four lamp settings × 48 occupied sites × eight draws. The baseline takes the first six grid angles. A stronger fixed policy could narrow the difference. Empty bays, false alarms, camera noise from real hardware and real aircraft geometry require separate evaluation. See the [methods and limitations](docs/METHODS.md) and [raw results](public/reference.json).

## How a decision travels through VYRA

```mermaid
flowchart TD
    A["3D hangar and inspection lab"] --> B["Python HTTP API"]
    B --> C["Simulated optical sensor"]
    C --> D["Six inspection agents"]
    D -->|"Next angle"| C
    D -->|"Evidence"| E["Fleet coordination"]
    E -->|"Review queue and shifts"| A
    B --> F["Session memory or Supabase"]
    B -->|"Optional events"| G["n8n review workflow"]
```

| Role | Decision or evidence |
| --- | --- |
| Atlas | Tests camera rays against occluders and computes illumination and projected width. |
| Vision | Reads simulated captures and records whether a site returned a signal. |
| Echo | Updates the probability of 48 locations and an empty bay. |
| Spectre | Challenges the most plausible site with low detection sensitivity. |
| Orbit | Ranks unused camera views by expected information gain and challenge weight. |
| Veritas | Stops on a return or exhausted angles and preserves the human review boundary. |
| Correlation | Groups observations by model, bay and site and identifies peers to compare. |
| Triage | Prioritises review, investigation, unfinished searches and initial surveys. |
| Dispatch | Assigns two simulated teams per station without double-booking an aircraft. |

The six inspection roles share an observation record. Three fleet algorithms coordinate the resulting work. The standard run uses mathematical agents. An optional local language model can choose among the three highest-ranked views. It never sees the hidden placement and cannot mark an aircraft reviewed.

## Integrations

**Supabase** — Apply the SQL files in [supabase/migrations](supabase/migrations) in filename order to a fresh project. Set `SUPABASE_URL` and `SUPABASE_SECRET_KEY` in the Python process environment, then restart. Keep the service credential server-side. The UI should display **Supabase**. The tables restrict access to the service role. Aircraft records use a revision counter so stale writes can be rejected. The catalog and benchmark tables hold the seed data. The app uses its packaged catalog and reference study locally.

For an isolated operator token, the optional [Edge Function](supabase/functions/vyra-sync/index.ts) accepts a private header. See [setup and recovery](docs/METHODS.md#private-gateway). Credentials are excluded from this repository. Offline sessions are temporary and never replayed automatically.

**Local model** — Start Ollama locally with a downloaded model, set `VYRA_MODEL` to its exact tag and restart VYRA. The server requests a constrained JSON choice from loopback port 11434. An invalid response or timeout falls back to Orbit. Leave this variable unset for reproducible demonstrations.

**n8n** — Import [the inactive workflow](integrations/n8n-review.json), attach Header Auth with `X-VYRA-Token`, then activate it. Set `N8N_WEBHOOK_URL` to the production webhook URL and `N8N_TOKEN` to the matching secret on the server. The workflow formats simulated review events. Connect your own destination if required. Delivery failures do not undo saved events.

## Verify the build

```sh
python server.py --check
python tools/study.py
python tests/browser_check.py
```

The backend tests cover geometry, observation boundaries, inference, fleet coordination, revisions, HTTP validation, integration contracts and reference results. The study regenerates the JSON and prints the totals. The last command runs a separate browser session with cloud and model settings disabled. It needs WebGL 2 and Edge or Chromium. Set `VYRA_BROWSER` to the browser executable if automatic detection fails.

## Code map

| Path | Purpose |
| --- | --- |
| [simulation.py](simulation.py) | Geometry, synthetic imager, agent loop and experiment |
| [operations.py](operations.py) | Peer comparisons, prioritisation and scheduling |
| [server.py](server.py) | Loopback API, persistence, concurrency checks and integrations |
| [public/airframe.js](public/airframe.js) · [viewer.js](public/viewer.js) | Procedural aircraft, camera navigation, bay rendering and replay |
| [public/app.js](public/app.js) · [app.css](public/app.css) | Screens, controls, responsive layout and transitions |
| [tests](tests) | Unit, integration and end-to-end browser checks |
| [public/vendor](public/vendor) | Bundled Three.js, Inter and IBM Plex Mono with their licence notices |

## Deployment boundary

The desktop build serves one operator on loopback. The hosted build isolates each visitor in a short-lived demo session. It has no public account system, live imagery, certified detector or real maintenance integration. Keep the operator server private. Before a multi-user pilot, add identity, station-level access policies, calibrated hardware trials and independent review of the decision workflow.
