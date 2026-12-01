# EfficientRoboJEPA website outline

This is the source of truth for the project page (`index.html`). When results change, update this file first and then
the matching block in `index.html`. Every number below names the run it comes from. Run folders are relative to
`robot_jepa_team/results/`.

Status labels: **PRELIM** means a placeholder from an older or mismatched setting, to be replaced. **FINAL** means
the result is settled.

## Repo layout and local preview

```
index.html               single page (Bulma CSS from CDN, no build step)
static/css/style.css     theme ("fast-forward" teal/amber palette)
static/js/main.js        hero video sync, wall-clock timers, efficiency plot
static/img/              logo, goal images, method diagrams (inline SVG lives in index.html)
static/videos/           re-encoded rollout clips (made by tools/make_assets.py)
tools/make_assets.py     rebuilds every clip/image from the results folders listed below
```

Preview: `python -m http.server 8000` in this folder, then open http://localhost:8000. To publish, push to
`github.com/MultyXu/EfficientRoboJEPA` and enable Pages (branch `main`, root). The site is then served at
`multyxu.github.io/EfficientRoboJEPA`.

## Visual identity

- **Concept:** "fast-forward through latent space": a ⏩ double chevron made of latent tokens.
- **Palette:** teal `#0e9f8e` = ours/fast; amber `#e08a1e` = large model/slow; slate gray `#6b7a8f` = small model.
  These colors are used the same way in every video label, plot and table.
- **Logo:** `static/img/logo.svg`.

## 1. Title and team

- **Title (TBD):** EfficientRoboJEPA: Scaling JEPA inference for robotic manipulation.
- **Authors** (order from `TinyML-proposal/neurips_2026.tex`): Michal Lewkowicz, Aryan Naveen, Neehal Tumma,
  Yutong Wen, Multy Xu. Equal contribution, names in alphabetical order by last name (stated after the course line).
- **Affiliation and course:** TODO (placeholder "TinyML course project").
- **Buttons:** Code (team repo, TODO link), Report (TODO), Proposal (TODO).

## 2. Hero: three synchronized rollouts and an efficiency plot

**Point to make:** the small model is fast but fails, the large model succeeds but is slow, and ours matches the
large model in less time.

- **Three side-by-side videos** of the same scene (same seed and goal), showing the left camera. The goal image is
  shown once, on the left.
- **Wall-clock playback:** the clips play at a speed proportional to their real planning time. Every clip is the
  same 18 env steps, retimed so that `clip seconds = planning s/decision × 18 / TIME_SCALE`. Each panel shows a
  running "planning time" counter. The fast method visibly finishes first.
- **Plot beside the videos:** mean final distance (cm, lower is better) vs planning time per decision (s, log
  axis). One series per benchmark, with a toggle between them. "Ours" is highlighted.

| panel | **PRELIM** source (full preset, CoffeeMachine, N = 64, seed 2) | result | s/decision |
|---|---|---|---|
| Small (100M) | `ladder_100m/n0064/trial_00002` | fail, 38 cm | 21.3 |
| Large (1B) | `ladder_1b/n0064/trial_00002` | success, 1 cm | 96.3 |
| Ours (100M draft → 1B cascade, M = 16, fp32) | `cascade_1b_100m_m16/n0064/trial_00002` | 6 cm, shown as a success under a placeholder 10 cm threshold (the benchmark uses 5 cm) | 45.4 |

- **Why PRELIM:**
  - Option (b), the 0.3 m Toaster runs (`obs_toaster_*`), has no successful episode, so it cannot show fail versus
    success.
  - On the fast benchmark, all three methods succeed on seeds 0–1 and fail on seeds 2–4.
  - The hero therefore uses the full-preset seed 2, which is the only seed where 100M fails and 1B succeeds.
  - In that run, "ours" is unquantized and has no running cost.
- **TODO (c):** run more fast-benchmark seeds with the final method (int8 + SageAttention + cascade). Pick a seed where
  100M fails, 1B succeeds and ours succeeds.
- **To swap the clips:** edit `HERO` in `tools/make_assets.py`, re-run it, then update the labels in `index.html`.

## 3. Abstract

One paragraph covering:

- **Problem:** CEM planning with a JEPA world model is slow, and the cost scales with the number of candidates N
  times the model size.
- **Observation:** both bigger models and more candidates improve planning.
- **Method:** we keep the large model's decisions but make each one cheaper:
  1. int8 SmoothQuant and 8-bit SageAttention speed up the predictor;
  2. a speculative-decoding cascade lets a small draft model score all candidates and the large model re-score only
     the top M.
- **Headline result:** on the fast ObstacleReach benchmark, the cascade matches 1B at N = 128 (14.2 vs 14.3 cm) with
  1.95× less planning time. **PRELIM**, 5 seeds.

## 4. Motivation

- **Naive rollouts are expensive:**
  - each CEM iteration rolls out N candidates over H steps with the predictor;
  - a full ObstacleReach episode at N = 64 takes 8.5 min (100M) or 31 min (1B);
  - planning dominates the time.
- **Scale helps:**
  - bigger models reach closer: 50M 36.6, 100M 37.1, 300M 24.2, 1B 17.9 cm (full preset, N = 64, 10 episodes);
  - more candidates help: 1B at N = 32 → 128 goes from 17.2 to 14.3 cm (fast benchmark).
- **Question:** can we get large-model, many-sample quality in a small-model time budget?
- **Figure:** a small "time per decision vs model size / N" bar chart, or reuse the hero plot.

## 5. Method

1. **Preliminary, the RoboJEPA pipeline** (inline SVG):
   - frozen V-JEPA 2.1 encoder → latent tokens;
   - an action-conditioned predictor rolls out H steps for N candidates;
   - goal-distance cost → CEM update → execute the first action (MPC).
2. **Ours** (inline SVG). It uses the same flow as diagram 1, but the shared blocks (observation, goal, encoder, goal cost,
   CEM, execute) are compact, title-only boxes because diagram 1 already explains them. Only the predictor box is replaced, by a dashed "PREDICTOR (OURS)" region holding
   N candidates → **draft predictor** (100M) → top M → **target predictor** (1B) → elites. A compact Goal cost
   box below it scores both predictors' rollouts, and the resample loop returns to the N candidates. Below it:
   - INT8 badges on the draft and target boxes;
   - card ① shows the quantized predictor: a large FP16 block (attention + MLP) becomes a smaller INT8 block via
     SmoothQuant + SageAttention, with an "activation outliers → smoothed" bar sketch and the 1B numbers
     (−23% ms/step, +0.5% error);
   - card ② shows the cascade cost: a 1B-scores-128 bar (43.6 s) above a draft + 1B stacked bar (11.4 + 11.0 s),
     labelled 1.95× faster;
   - cascade: the draft scores all N candidates, keeps the top M, the target re-scores them, and elites come from
     the target's scores;
   - running cost and view weights, from the benchmark config.

## 6. Results

1. **Quantization** (FINAL for the bench numbers; source `robot_jepa_team/QUANTIZATION.md`):
   - predictor ms/step and holdout L1 for fp16, `w8a8_smooth` and `w8a8_smooth+sage` at 100M and 1B.
   - 1B: 255.3 → 196.7 ms/step (−23%), L1 +0.53%.
2. **Spec-dec cascade** (PRELIM, 5 seeds; source `robot_jepa_team/SPEC_DEC_CASCADE.md`):
   - 1B N=32, cascade 128→32 and 1B N=128: success, mean distance, per-seed distances, s/decision.
3. **Rollout gallery:** successful rollouts with both cameras. Currently fast-cascade seeds 0 and 1 and full-preset
   cascade seed 0.

## Update checklist

1. Put new numbers here first, then change PRELIM to FINAL.
2. Edit `HERO`, `GALLERY` and `TIME_SCALE` in `tools/make_assets.py`, then run it.
3. Update `PLOT_DATA` in `static/js/main.js`, the tables in `index.html`, and the abstract numbers.
