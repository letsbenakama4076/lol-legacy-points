# League of Legends legacy points

A static site: plain HTML, JavaScript and JSON, with no build step.

- `index.html`: the page and its styles
- `app.js`: the charts
- `dash.js`: a small loader that fetches `data/*.json` and redraws charts on load and on resize
- `d3.min.js`: d3 v7, included locally
- `data/`: the datasets, one JSON array per file

## Run it locally

```
python3 -m http.server 8000
```

Then open http://localhost:8000. Opening `index.html` directly as a file won't work, because browsers block `fetch` from `file://` pages.

## Publish on GitHub Pages

```
cd lol-legacy-points
git init && git add . && git commit -m "Legacy points site"
gh repo create lol-legacy-points --public --source=. --push
gh api -X POST repos/{owner}/lol-legacy-points/pages -f "source[branch]=main" -f "source[path]=/"
```

If you'd rather not use the API call, enable Pages in the repo instead: Settings → Pages → Deploy from a branch → `main` / root. After a minute or so the site is live at `https://<your-username>.github.io/lol-legacy-points/`.

To update the site, edit the files, commit and push. Pages redeploys on every push.
