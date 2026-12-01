# EfficientRoboJEPA project page

This is a single-page project website with no build step. Structure, content sources and the update checklist are in
[website_outline.md](website_outline.md).

## View locally

```bash
python -m http.server 8000      # run in this folder
# open http://localhost:8000
```

Open the page through the local server, not as a `file://` path, so the videos load and play.

## Rebuild the videos and images

```bash
python tools/make_assets.py --results ../robot_jepa_team/results   # needs ffmpeg
```

The clip choice is set in `HERO`, `GALLERY` and `TIME_SCALE` at the top of `tools/make_assets.py`. The script also
writes `static/assets.json` with each clip's source run, final distance and planning time. Copy those values into the
hero labels in `index.html`.

## Publish on GitHub Pages

1. Create a public repo `MultyXu/EfficientRoboJEPA` and push `main`.
2. In the repo, go to Settings → Pages → Deploy from branch → `main` / root.
3. The site goes live at `https://multyxu.github.io/EfficientRoboJEPA/`.
