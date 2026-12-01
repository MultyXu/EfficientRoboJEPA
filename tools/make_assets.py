"""Rebuild the site's video and image assets from experiment result folders.

Usage: python tools/make_assets.py [--results ../robot_jepa_team/results]
Needs ffmpeg on PATH. See website_outline.md for what each asset shows.
"""
import argparse
import csv
import json
import shutil
import subprocess
from pathlib import Path

SITE = Path(__file__).resolve().parents[1]

# Hero: same seed for all three. PRELIM: full preset (CoffeeMachine, N=64), seed 2.
HERO = {
    "small": "ladder_100m/n0064/trial_00002",
    "large": "ladder_1b/n0064/trial_00002",
    "ours": "cascade_1b_100m_m16/n0064/trial_00002",
}
# Clip length = total planning time / TIME_SCALE (so playback speed is proportional to real wall-clock planning).
TIME_SCALE = 72.0
# Gallery: successful rollouts, both cameras side by side, played at a fixed 2 frames/s.
GALLERY = {
    "gallery_fast_cascade_seed0": "fast_cascade_1b_100m_m32/n0128/trial_00000",
    "gallery_fast_cascade_seed1": "fast_cascade_1b_100m_m32/n0128/trial_00001",
    "gallery_cascade_seed0": "cascade_1b_100m_m16/n0064/trial_00000",
    "gallery_cascade_seed6": "cascade_1b_100m_m16/n0064/trial_00006",
}
X264 = ["-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "20", "-preset", "slow", "-movflags", "+faststart", "-an"]


def ffmpeg(*args):
    subprocess.run(["ffmpeg", "-v", "error", "-y", *args], check=True)


def duration(path):
    out = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(path)],
                         check=True, capture_output=True, text=True).stdout
    return float(out)


def trial_row(trial):
    rows = list(csv.DictReader(open(trial.parent / "trials.csv")))
    seed = str(int(trial.name.split("_")[1]))
    return next(r for r in rows if r["seed"] == seed)


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--results", default=str(SITE.parent / "robot_jepa_team" / "results"))
    results = Path(p.parse_args().results)
    vid, img = SITE / "static" / "videos", SITE / "static" / "img"
    vid.mkdir(parents=True, exist_ok=True)
    img.mkdir(parents=True, exist_ok=True)

    meta = {"time_scale": TIME_SCALE, "hero": {}, "gallery": {}}
    for name, rel in HERO.items():
        trial = results / rel
        row = trial_row(trial)
        src = trial / "episode_task_0_img_0_raw.mp4"
        planning = float(row["planning_latency_total_s"])
        target = planning / TIME_SCALE
        speed = duration(src) / target
        ffmpeg("-i", str(src), "-vf", f"setpts=PTS/{speed:.6f},scale=640:-2:flags=lanczos,fps=30", *X264,
               str(vid / f"hero_{name}.mp4"))
        meta["hero"][name] = {
            "source": rel, "success": row["success"] == "True",
            "final_distance_cm": round(float(row["final_distance_m"]) * 100, 1),
            "planning_total_s": round(planning, 1),
            "planning_per_decision_s": round(planning / float(row["planning_steps_executed"]), 1),
            "clip_s": round(target, 2),
        }
    shutil.copy(results / HERO["large"] / "goal_img_0.png", img / "hero_goal.png")

    for name, rel in GALLERY.items():
        trial = results / rel
        row = trial_row(trial)
        a, b = trial / "episode_task_0_img_0_raw.mp4", trial / "episode_task_0_img_1_raw.mp4"
        ffmpeg("-i", str(a), "-i", str(b), "-filter_complex",
               "[0:v][1:v]hstack=inputs=2,setpts=PTS*2.5,scale=960:-2:flags=lanczos,fps=30", *X264,
               str(vid / f"{name}.mp4"))
        ffmpeg("-sseof", "-0.2", "-i", str(a), "-frames:v", "1", str(img / f"{name}_final.jpg"))
        meta["gallery"][name] = {"source": rel, "success": row["success"] == "True",
                                 "final_distance_cm": round(float(row["final_distance_m"]) * 100, 1)}

    (SITE / "static" / "assets.json").write_text(json.dumps(meta, indent=2) + "\n")
    print(json.dumps(meta, indent=2))


if __name__ == "__main__":
    main()
