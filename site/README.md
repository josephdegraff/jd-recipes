# recipes.jdegraff.com — site

Astro front end for the recipe collection in this repo. Recipes live at the
repo root in course folders (`mains/`, `soups/`, …) as `.cook.md` files,
synced from Joe's Obsidian vault; this `site/` folder is excluded from that
sync's rsync `--delete`, so it survives recipe updates.

Design: the jdegraff.com line-diagram system (labelled title/nav/filter/
recipes/reader panels, connector arrows, monospace chrome + Literata serif),
shifted slightly pinker — rose-tinted surfaces, borders, links, and selected
states. See `src/styles/tokens.css`.

## Build

```sh
cd site
npm install
npm run build   # reads ../<course>/**/*.cook.md, writes dist/
```

`RECIPES_DIR` overrides where recipes are read from (local testing).
An empty collection builds fine — the index shows a "not synced yet" note.

## Deploy (Cloudflare Pages)

- Connect this repo (`josephdegraff/jd-recipes`), production branch `main`
- Root directory: `site`
- Build command: `npm run build`
- Build output directory: `dist`
- Custom domain: `recipes.jdegraff.com`

Every push to `main` (including vault recipe syncs) rebuilds and deploys.

## Notes

- YAML frontmatter is parsed separately for metadata/filters; the official
  `@cooklang/cooklang` parser handles ingredients, steps, timers, sections.
- Servings scaler: phase 2 (fraction quantities need display-text parsing).
