# Pixel Forge

A professional, browser-based graphic design studio. **No server, no account, no build step** — open `index.html` and start designing.

Built with plain HTML5, CSS3 and vanilla JavaScript (Canvas 2D, IndexedDB, LocalStorage).

## Run it

1. Unzip the archive.
2. Double-click `index.html` (works from `file://` in current Chrome, Edge, Firefox and Safari).

Optional: serve the folder with any static server (`npx serve .`, `python3 -m http.server`) — nothing requires it.

> Web fonts (Playfair Display, Bebas Neue, Poppins …) load from Google Fonts when you are online. Offline, text falls back to similar system fonts; everything else works the same.

## What you can do

| Area | Features |
|---|---|
| Canvas | Zoom (Ctrl/⌘ + scroll, pinch, +/−), pan (scroll, Space-drag, Hand tool), fit / 100% / zoom-to-selection, configurable canvas size & presets, grid, rulers, draggable guides |
| Elements | Text (font, size, weight, italic, underline, caps, alignment, line height, letter spacing, fill, outline, shadow), rectangle / rounded / ellipse / line / polygon / star / arrow / heart, images (import, crop, resize, rotate, flip, opacity, corner radius) |
| Fills | Solid, linear and radial gradients, outlines (solid / dashed / dotted), drop shadows, canvas background as colour, gradient or image |
| Editing | Click, shift-click and marquee selection · move / resize / rotate with handles · Shift to constrain, Alt to scale from centre or duplicate while dragging · smart guides & snapping (objects, canvas, guides, grid) · nudge with arrows |
| Layers | Select, rename (double-click), hide, lock, duplicate, delete, drag to reorder, group / ungroup, align & distribute, z-order commands |
| History | Undo / redo (120 steps), copy / cut / paste (also across projects), duplicate |
| Templates | 12 original editable templates: social posts, Instagram stories, YouTube thumbnails, posters, flyer, wallpapers |
| Projects | Create / rename / duplicate / delete / reopen, autosave + manual save, thumbnails and timestamps, last project reopens on refresh, portable `.pixelforge` project files (import & export, images included) |
| Assets | Reusable image library, saved elements, project colours, built-in and custom palettes |
| Export | PNG (1×–4×, transparent background), JPEG (quality slider), SVG — entire canvas or selected layers |

## Keyboard shortcuts

Press **?** inside the app for the full list. Highlights:

`V` select · `H` hand · `T` text · `R` rectangle · `O` ellipse · `L` line · `P` polygon · `S` star · `I` image · `C` crop
`Ctrl/⌘ + Z / Shift+Z` undo / redo · `D` duplicate · `G` group · `Shift+G` ungroup · `S` save · `E` export · `0` fit

## Project structure

```
index.html
css/style.css
js/
  util.js        helpers, geometry, icons, event bus
  store.js       centralized state, preferences, selection, undo/redo history
  db.js          IndexedDB wrapper (projects, assets, library) + image asset cache
  elements.js    element model, shape paths, text layout, fonts
  render.js      canvas renderer (editor, thumbnails and export share it)
  ops.js         editing operations: add, group, align, order, clipboard …
  stage.js       interactive canvas: viewport, tools, snapping, crop, text editing, rulers
  ui-core.js     toasts, modals, menus, tooltips, shortcut dialog
  panels.js      tool rail, top bar, layers / elements / assets panels, floating bars
  inspector.js   contextual properties panel
  templates.js   starter templates
  projects.js    project storage, autosave, home screen & gallery
  export.js      PNG / JPEG / SVG export
  main.js        shortcuts, paste handling, onboarding tour, boot
assets/          logo and favicon
```

## Data & privacy

Everything stays in your browser: projects, images and library items in IndexedDB; preferences in LocalStorage. Use **File → Save project file** for backups or to move work between browsers. Clearing site data removes saved projects.

## Notes

- SVG export keeps text live and references fonts by name; use PNG when the exact typeface matters.
- Maximum raster export: 16,384 px per side / 200 megapixels.
