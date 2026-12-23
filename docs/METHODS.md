# VYRA · Methods and reproducibility

[Back to the hangar](../README.md)

## From a camera ray to a decision

The exterior aircraft are interactive Three.js models. Inspection uses a separate abstract 3D bay with box-shaped obstructions. Each model and zone gets a repeatable layout. These boxes do not reproduce a manufacturer's internal geometry.

1. **Visibility.** Twenty camera centres face the origin. Each view samples the centre and four offsets of each of 48 target sites. A sample must fit the 33° half-angle and its segment must miss every box. The segment test intersects the three axis-aligned slab intervals with the interval from zero to one. Parallel segments require an explicit inside-slab check. This gives 4,800 sampled rays per layout.
2. **Light.** For distance d in metres, incidence cosine c and fractional lamp power P, the relative light proxy is L = Pc / d². A 42 mm target and 690 pixel focal length give a projected-width proxy W = 0.042 × 690 × c / d.
3. **Observation.** If f is the visible fraction, the simulated detection probability is q = 0.985 × f × min(1, L / 0.98) × min(1, W / 27). The response constants are illustrative. There is no empirical calibration, lens distortion, specular reflection, sensor saturation model or learned image classifier. Successful observations localise exactly. The simulator generates no false positives.
4. **Inference.** The initial probability of an empty bay is 0.1. Each occupied site gets 0.9 / 48. A miss multiplies each probability by (1 − q) for that site, then renormalises the vector. The empty hypothesis has q = 0. A positive collapses the posterior onto the detected site. The planner never receives the hidden site or draw seed.
5. **Challenge.** Site sensitivity is 1 − ∏(1 − q) over captured views, assuming independent misses. Mean sensitivity is averaged over all 48 sites. It is possible to have strong average sensitivity and a blind corner. Spectre selects the highest posterior site below 80% sensitivity.
6. **Selection.** The expected information gain in bits is H(prior) − Pr(miss) × H(posterior given miss). A positive has zero remaining entropy. Orbit adds 0.22 times the challenged site's detection probability to the gain for each unused angle. This heuristic weight is a design choice. It is separate from reported information gain.
7. **Review.** The automatic run takes at most six new views. A signal stops search. Exhausting 20 views without a return leaves the case unresolved. Only a human interaction can record a review, and only after a return.

## Reproducing the comparison

Run `python tools/study.py` and inspect [reference.json](../public/reference.json). The experiment enumerates 4 × 3 × 4 configurations. For each, 48 placements and eight deterministic draw seeds produce 384 occupied trials per policy. Each policy stops at the first return or six views. View count for a miss is capped at six. All views before the first return are misses, so the all-miss path can be computed once per configuration and policy.

The draw for a given placement, replicate and view is shared across policies. Draws are also reused across layouts. These are matched synthetic comparisons, not independent field samples. The fixed policy takes the first six positions in row-major order. This is a deliberately simple benchmark. A future evaluation should compare optimised fixed plans, random policies and information gain without the challenge bonus on unseen geometries. Add empty trials, false detections and calibrated data before interpreting real-world utility.

## Fleet operations

A peer match requires the same airframe model, bay and site. It suggests a comparison without inferring a common cause. Triage uses exercise weights and durations in [operations.py](../operations.py). Each station schedules the next job on the earlier available of two teams, delayed until its assigned aircraft is also free. This greedy scheduler prevents overlap and makes no optimality claim.

## Local API

| Method and route | Purpose |
| --- | --- |
| GET /api/fleet | Inventory, statuses, stations, queue, findings, integration flags and latest events |
| GET /api/case?tail=PX-101&bay=0 | Public belief, history, geometry, rankings and trace |
| GET /api/benchmark?kind=0&bay=0&power=85 | Rerun one paired experiment |
| POST /api/change | Send a tail, current rev, bay and an op of start, scan, run or review |
| POST /api/batch | Send bay and items, each with tail and rev, for up to 120 distinct aircraft |

All mutations use same-origin JSON. The browser submits groups of 12. The server uses up to four batch workers and serialises repository updates. Each tail retains three bay snapshots and up to 100 events. The activity feed presents the newest 300 across the fleet. Starting a challenge replaces that bay's current run. Export the record before resetting or shutting down a session.

## Private gateway

Direct Supabase and gateway access are alternatives. Direct environment variables take precedence. For a new private deployment, apply both migrations, generate a long random operator token privately, and configure its lowercase SHA-256 hex digest as the Supabase function secret VYRA_OPERATOR_SHA256. Deploy vyra-sync with the built-in JWT check disabled only when using its custom header check. The function keeps the service-role key in the Supabase runtime.

Create an ignored operator.local.json next to server.py on the operator machine, with the following shape. Replace the placeholders privately. Never commit or distribute the profile.

```json
{
  "url": "https://YOUR_PROJECT.supabase.co/functions/v1/vyra-sync",
  "token": "YOUR_PRIVATE_RANDOM_OPERATOR_TOKEN"
}
```

Restart VYRA and check the storage indicator. A network failure at gateway startup opens a temporary offline session. Authentication errors stop startup. Export activity before reconnecting. Offline work has no automatic upload. On a revision conflict, refresh the aircraft before submitting another change. Keep the application bound to loopback.

## Further reading

These papers motivate individual techniques. VYRA implements simplified models and makes no claim to reproduce the published experiments.

- Williams, Barrus, Morley and Shirley, [An Efficient and Robust Ray–Box Intersection Algorithm](https://perso.univ-lyon1.fr/jean-claude.iehl/Public/educ/M1IMAGE/williams_box.pdf). Slab intersection and numerical edge cases.
- Quéau, Wu and Cremers, [Semi-Calibrated Near-Light Photometric Stereo](https://cvg.vision.in.tum.de/_media/spezial/bib/ssvm_ps.pdf). Near-field illumination and distance dependence.
- [An information gain formulation for active volumetric 3D reconstruction](https://doi.org/10.1109/ICRA.2016.7487527). Information-based view planning. VYRA instead searches a finite set of object hypotheses.
