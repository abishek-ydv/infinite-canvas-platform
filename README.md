# ♾️ Infinite Canvas Platform

A dependency-free, local-first infinite canvas editor. Designed as a high-performance Phase 1 prototype, it runs instantly in your browser without any build steps.

## 🧑‍💻 For Users

### 🌟 Features
- **Infinite Workspace:** Boundless pan and zoom with mouse/trackpad controls, fit-to-content, and a live minimap.
- **Smart Grids:** Includes dot, line, and isometric grids with precise snap-to-grid capabilities.
- **Rich Shapes Library:** Core diagramming shapes including rectangles, ellipses, sticky notes, database blocks, cloud/server icons, and swimlanes.
- **Local-First & Export:** Autosaves locally with undo/redo history. Supports image imports and JSON, PNG, and SVG exports.

### 🚀 Getting Started
**Browser Mode:** Simply open `index.html` in your web browser.
**Standalone App Mode (Windows):** Double-click `Infinite Canvas.cmd` to run as an isolated local application.

---

## 🛠️ For Developers

### 🏗️ Architecture & Tech Stack
- **Environment:** Web Browser / Static Server
- **Languages:** HTML5, Vanilla JavaScript, CSS3
- **Core Components:**
  - `index.html`: The editor shell, toolbar, and inspector panels.
  - `styles.css`: CSS variables and flexbox/grid layouts for the responsive work surface.
  - `src/app.js`: The monolithic engine handling the HTML5 Canvas 2D API renderer, editor state, spatial hit testing, transform matrices (pan/zoom), and history stack.

### ⚙️ Development Setup
- No Node.js, Webpack, or Vite required. This is an intentional dependency-free prototype.
- You can run it via `file://` protocol, or use `npx serve .` to test export functionalities that might trigger CORS issues if run purely locally.
- Future refactoring plans: Split `src/app.js` into modular packages (engine, UI, persistence, shapes) as the PRD advances to Phase 2.
