# lqsaf — links

Minimal CLI-style link site with Mount Fuji background.

## Background Image

**File:** `fuji.svg`

**Source:** Created specifically for this project (original vector artwork).

**License:** CC0 1.0 Universal (Public Domain Dedication) — free to use, modify, and distribute without attribution.

The SVG is a lightweight vector illustration of Mount Fuji (approx. 1.5 KB), optimized for web use. It serves as a placeholder; replace with a photograph if desired while keeping the same filename and aspect ratio.

## Structure

- `index.html` — main HTML structure
- `style.css` — terminal styling, Fuji background with 20% black overlay, responsive
- `script.js` — loads data and renders the CLI interface
- `data.json` — projects and social links (single source of truth)
- `fuji.svg` — background image (CC0)

## Adding a Project

Edit `data.json` and add an entry to the `projects` array:

```json
{
  "name": "project-name",
  "description": "short description",
  "url": "https://example.com/"
}
```

No HTML or JS changes required.

## Adding a Social Link

Edit `data.json` and add an entry to the `social` array:

```json
{
  "name": "platform",
  "url": "https://example.com/user"
}
```

## Deploy to GitHub Pages

Push to `main` branch and enable GitHub Pages in repository settings (source: Deploy from branch → main → /root).

## Accessibility

- Semantic HTML with ARIA labels
- Keyboard navigable (Tab, Enter, Space)
- Focus visible outlines
- Respects `prefers-reduced-motion` and `prefers-contrast`
- Responsive down to 320px
- No external dependencies, analytics, or trackers