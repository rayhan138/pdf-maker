# PDF Maker Pro - Project Roadmap

This document serves as a master tracker for the development phases of the PDF Maker application. It outlines what we are currently building and the planned features to elevate the app into a premium, professional-grade tool.

---

## Phase 1: Native Desktop Integration (Current Focus)
**Goal:** Transform the web-based app into a lightweight, native Windows `.exe` application.

*   [ ] **Tauri Initialization:** Inject Tauri into the existing Vite project.
*   [ ] **Dependency Setup:** Install `@tauri-apps/cli` and `@tauri-apps/api`.
*   [ ] **Configuration:** Setup `tauri.conf.json` for a 1280x800 default window size and proper routing to the Vite frontend (`../dist`).
*   [ ] **Build & Compile:** Run `npm run tauri build` to generate the final installer.
*   [ ] **Validation:** Ensure all file reading (batch uploads) and PDF exports (jsPDF) work flawlessly within the native WebView2 environment.

---

## Phase 2: Unbreakable Performance (Next Step)
**Goal:** Optimize the engine so that editing massive 200+ page documents consumes minimal RAM and CPU.

*   [ ] **Canvas Virtualization:** Instead of rendering 200 `fabric.js` canvases simultaneously, only render the visible canvases. Swap inactive pages with flat, low-memory thumbnail images.
*   [ ] **Debounced Rendering:** Delay the generation of thumbnails until the user *finishes* moving an object (on mouse release) to completely eliminate micro-stutters when dragging elements around on complex pages.

---

## Phase 3: Pro-Level Workflow Tools
**Goal:** Implement industry-standard design tools to speed up layout workflows.

*   [ ] **Smart Alignment Snapping (Smart Guides):** When dragging an image or text, display magenta/cyan lines that help the user snap the object perfectly to the center of the page or align it precisely with other objects.
*   [ ] **Custom Right-Click Context Menus:** Disable the default browser right-click menu and build a beautiful, custom menu that appears when right-clicking the canvas or objects. Options should include: *Copy, Paste, Bring Forward, Send to Back, Duplicate, and Delete.*
*   [ ] **Dedicated Layers Panel:** Create a new tab in the left sidebar that lists every object (text, shape, image) on the current page, allowing drag-and-drop Z-index reordering.

---

## Phase 4: Visual Polish & Micro-Interactions
**Goal:** Elevate the aesthetics to match premium, modern software (like Figma or macOS native apps).

*   [ ] **Glassmorphism:** Add subtle "frosted glass" blurs (`backdrop-filter`) behind floating panels and menus.
*   [ ] **Fluid Transitions:** Implement smooth CSS scale-and-fade animations for when pages are added, deleted, or reordered.
*   [ ] **Momentum Tuning:** Continue tweaking the friction physics of the Momentum Panning (Hand Tool) to ensure it feels perfectly weighted.
