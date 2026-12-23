# Duet Scribe

A Kindle Scribe–inspired digital paper notebook, PDF bookshelf with direct stylus annotations, and Google Drive reader crafted for the **Lenovo Chromebook Duet 9 (2024)** and ChromeOS tablets.

**Live App (GitHub Pages):** https://gigneshpatel-code.github.io/duet-scribe/

## Features

- **PDF Bookshelf & Reader** — Import local PDFs or pull PDFs directly from Google Drive, view Page 1 cover thumbnails, track reading progress, bookmark pages, switch between Single Page and Two-Page Landscape Spread, annotate directly with a USI stylus, drop collapsible margin sticky notes, and export annotated PDFs.
- **Notebooks** — 8 digital paper templates (*College Ruled*, *Wide Ruled*, *Dot Grid*, *Square Grid*, *Cornell Notes*, *Daily Planner*, *Blank*, and *Music Staff*), multi-page notebooks, folder organization, and full PDF export.
- **USI Stylus & Tablet Ergonomics** — Pressure-sensitive Pen, Fountain Pen, Pencil, Highlighter, and Stroke Eraser; one-tap **Palm Rejection (Stylus-Only)** mode; left/right edge floating writing dock; and Paper White, Warm Sepia, and Dark Ink e-ink reading themes.
- **Google Drive & Google Picker** — Client-side OAuth 2.0 (`drive.file` and `drive.metadata.readonly`, with access tokens kept strictly in memory) to browse/pick PDFs from Drive and save notebooks or annotated books back to Drive.

## Install on Your Lenovo Chromebook Duet 9

1. Open **https://gigneshpatel-code.github.io/duet-scribe/** in Chrome on your Chromebook.
2. Click the **Install** icon in Chrome's address bar (or the **Install on Chromebook** button in the sidebar).
3. Launch **Duet Scribe** full-screen from your ChromeOS App Launcher — works offline too.

## Free Google Drive Setup (No Billing Card Required)

1. Create a free project in the Google Cloud Console (skip billing).
2. Enable **Google Drive API** and **Google Picker API**.
3. Under **Google Auth Platform → Audience**, choose **External** (Testing mode) and add your Gmail address as a **Test User**.
4. Under **Google Auth Platform → Clients**, create a **Web application** OAuth 2.0 Client ID and add `https://gigneshpatel-code.github.io` under **Authorized JavaScript origins**.
5. Paste the generated Client ID (`...apps.googleusercontent.com`) into **Google Drive → Drive Settings** inside Duet Scribe (or save it as a repository variable `VITE_GOOGLE_CLIENT_ID` in GitHub Settings → Secrets and variables → Actions).

## Local Development

```bash
npm install
npm run build
npm start
# Opens at http://localhost:8080
```
