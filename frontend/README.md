# Rock Rajesh Academy – Website (Frontend, Phase 1)

A premium, fully responsive React frontend for **Rock Rajesh Academy** (Dance | Music | Acting).
This is the client-preview version: all 15 public pages are built with **sample/dummy data**.
The backend (database, login, fee management, dashboards, payments) comes in the next phase.

## Tech stack
- React 18 + Vite 5
- React Router 6
- Plain CSS (no UI library) – royal purple, black, navy and gold theme
- Google Fonts: Cinzel (headings) and Poppins (body)

## Run it

You need Node.js 18 or newer.

```bash
cd frontend
npm install
npm run dev        # opens http://localhost:5173
```

Build for production:

```bash
npm run build      # output goes to frontend/dist
npm run preview    # test the production build locally
```

## Pages (15)
| Page | Route |
|---|---|
| Home | `/` |
| About Academy | `/about` |
| Founder Biography | `/founder` |
| Dance / Music / Acting Courses | `/courses/dance` · `/courses/music` · `/courses/acting` |
| Branches | `/branches` |
| Online Student Registration | `/register` |
| Student Login (UI preview) | `/login` |
| Achievements | `/achievements` |
| Photo & Video Gallery | `/gallery` |
| Events & Competitions | `/events` |
| Masters & Faculty | `/faculty` |
| Testimonials | `/testimonials` |
| Contact Us | `/contact` |

## Replacing the dummy data

**Almost all content lives in one file: `src/data/siteData.js`.**

| What | Where |
|---|---|
| Phone, email, address, social links, WhatsApp number | `site` |
| Logo | `site.logo` (default `/logo.jpg`). Put the new logo in `public/` and change the path. |
| Hero background (real performance photo) | `site.heroImage` e.g. `'/images/hero.jpg'` |
| Branch details | `branches` |
| Courses | `courseCategories` |
| Masters / faculty | `faculty` (set `image: '/images/name.jpg'`) |
| Achievements, student awards, certificates | `achievementRecords`, `studentAchievements`, `certificates` |
| Gallery photos and videos | `galleryItems` (set `image` and, for videos, `video`) |
| Events | `events` |
| Testimonials | `testimonials` |

**Adding photos:** copy image files into `public/images/` and reference them as `/images/your-file.jpg`.
Wherever `image` is `null`, a branded placeholder tile is shown.

**Hiding the "Sample" labels:** set `SHOW_SAMPLE_TAGS = false` at the top of `siteData.js`
once the real content is in place.

## Deploying the preview
`npm run build` creates a static site in `dist/`. It can be hosted on Netlify, Vercel or
Cloudflare Pages. A `public/_redirects` file is included so page refreshes work on Netlify.
For Vercel, add a rewrite of all paths to `/index.html`.

## What is not connected yet (Phase 2)
- The registration and contact forms only show a confirmation (nothing is saved).
- The login page is a preview; there are no dashboards yet.
- No payments, QR ID cards, PDF profiles, attendance, fee reports or admin panel.

## Folder structure
```
frontend/
├─ public/            logo, robots.txt, _redirects, (images/ for real photos)
├─ src/
│  ├─ components/     Navbar, Footer, Layout, Reveal, Placeholder, ...
│  ├─ data/siteData.js   all editable content
│  ├─ pages/          one file per page
│  ├─ index.css       theme and styles
│  ├─ App.jsx         routes
│  └─ main.jsx
├─ index.html
├─ package.json
└─ vite.config.js
```
