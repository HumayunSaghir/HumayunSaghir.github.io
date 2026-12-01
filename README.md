# Humayun Saghir · Portfolio

Personal portfolio of Humayun Saghir, software engineer and MERN stack developer.

**Live:** [humayunsaghir.github.io](https://humayunsaghir.github.io)

## Highlights

- Selected work: Serviqo, ByteBlog and FileVault, each with live links, source code and Docker images
- "How I build" cards on full-stack development, caching, security, deployment and problem solving
- Live LeetCode stats (solved by difficulty, strongest topics, languages)
- Live GitHub stats with a contribution graph and selected repositories
- Latest Medium articles
- Downloadable resume

## How it works

A static site (HTML, CSS and vanilla JavaScript) with no build step, hosted on GitHub Pages.

Live numbers come from `data/stats.json`. A GitHub Actions workflow runs `scripts/fetch-data.mjs` on every push and once a day, which pulls the latest data from LeetCode, GitHub and Medium and then deploys the site. If a source is unavailable, the last saved values are used.

## Run locally

```bash
npx serve .                      # or any static file server
node scripts/fetch-data.mjs      # optional: refresh data/stats.json
```

## Structure

```
index.html                 Page content
assets/css/style.css       Styles (design tokens at the top)
assets/js/main.js          Live stats, carousel, animations
assets/img/                Project screenshots and icons
data/stats.json            LeetCode, GitHub and Medium data
scripts/fetch-data.mjs     Refreshes data/stats.json
.github/workflows/         Deploys to GitHub Pages
```
