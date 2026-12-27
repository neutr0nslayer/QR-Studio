# QR Studio — Privacy-First QR Code Generator & Social Profile Creator

A modern, Docker-based **Progressive Web Application (PWA)** for generating customized QR codes, WhatsApp click-to-chat codes, social media QR codes, standalone link-in-bio pages, and local document scans — **without accounts, logins, or cloud databases**.

Built with a **Rust + WebAssembly** core engine and a **React + TypeScript + Tailwind CSS** frontend, packaged in a hardened multi-stage Docker container served by Nginx.

---

## Core Privacy Principles

| Principle | Behavior |
|---|---|
| **Authentication** | Not required — zero registration, zero login, zero passwords |
| **Data Processing** | 100% local in-browser (Rust/WASM + Canvas/IndexedDB) |
| **Cloud Storage** | None — QR payloads, logos, and profiles are never uploaded |
| **Local Persistence** | Optional browser IndexedDB storage with one-click full wipe |
| **Portability** | Versioned `v1.0` JSON import/export (single or multi-item bundles) |
| **Tracking & Analytics** | Disabled — zero third-party scripts or telemetry |
| **Offline Support** | Installable PWA with local Service Worker caching |

---

## Feature Overview

### M-01 · Standard QR Code Generator
- Supports **Website URL**, **Plain Text**, **Wi-Fi credentials**, **vCard Contact**, **Email**, **SMS**, **Phone**, **Geographic Location**, and **Custom URL**.
- Dynamic input forms per type with real-time validation and instant live preview.

### M-03 · Custom Logo Integration
- Upload custom **PNG, JPG/JPEG, SVG, or WebP** logos (up to 2 MB, processed locally).
- **SVG Sanitization**: Rejects uploaded SVGs containing `<script>`, `<foreignObject>`, `<iframe>`, `javascript:`, or inline `on*` event handlers.
- Built-in vector logo library for major social platforms (including WhatsApp and WeChat).
- Controls for exact centering, X/Y offset fine-tuning, scale (with oversize readability warnings), transparent/white/custom background, border width & color, frame shape (square, rounded, circle), and padding.

### M-04 · QR Design Customization & Scanability Validation
- Customize foreground, background, eye frame, and eye center colors.
- Optional **linear** and **radial** foreground gradients.
- Module patterns: **Square**, **Rounded**, **Dots**, and **Diamond**.
- Eye marker styles: **Square**, **Rounded**, and **Circle**.
- Configurable quiet zone (margin) and Error Correction Levels (**L 7%**, **M 15%**, **Q 25%**, **H 30%**).
- Real-time **Scanability Score** evaluating WCAG contrast ratio, inverted color detection, quiet-zone width, and logo-to-error-correction ratio.

### M-05 · Social Media QR Generator
- Supports **18 built-in platforms**: WhatsApp (with optional pre-filled message), WeChat, Instagram, Facebook, YouTube, TikTok, LinkedIn, X, Telegram, Pinterest, Snapchat, Threads, Reddit, Discord, GitHub, Behance, Dribbble, and Spotify — plus a **Custom** platform option.
- Accepts either a `@username`/handle, phone number (for WhatsApp), or full profile URL with automatic URL normalization and platform branding.

### M-06 · Custom Social Profile Creator
- Create personal or business link-in-bio pages locally with avatar/logo, bio, optional contact details, social links, and custom buttons (add, edit, reorder, toggle, delete).
- Theme customizer: background color or image, text color, button color/shape, font family, and layout (Centered, Glass Card, Minimal) with a live mobile frame preview.
- **Self-Contained HTML Export**: Downloads a single `.html` file ready to host on GitHub Pages, Netlify, Cloudflare Pages, or any static web server.
- **Profile QR Generation**: Supports either a self-hosted public URL or an offline multi-link vCard QR (never misrepresents a local-only profile as publicly hosted).

### M-07 · JSON Import & Export (Schema v1.0)
- Export single QR configurations, social profiles, or multi-item backup bundles.
- Strict v1.0 schema validation with clear error messages for invalid JSON, unsupported versions, missing required fields, or unsafe script content.

### M-08 · Local Library (IndexedDB)
- Save, search, filter, open/edit, duplicate, export, and delete configurations directly inside browser IndexedDB.
- Multi-select bundle export and one-click **Clear All Local Data**.

### M-09 · Download & Clipboard
- Export QR codes as **PNG**, **JPG**, **SVG**, or **PDF**.
- Selectable output resolution: **512 × 512**, **1024 × 1024**, **2048 × 2048**, or custom pixel dimensions (`256–4096 px`).
- One-click **Copy QR Image** (with automatic PNG download fallback if image clipboard is unavailable), **Copy Encoded Content**, and **Copy Destination URL**.

### M-10 · Local Document Scanner
- Upload document images or capture directly using the device camera (`getUserMedia`).
- **Auto Corner Detection & Perspective Deskew** powered by Rust/WASM (`detect_document_corners` + `perspective_warp_rgba`) with interactive 4-corner draggable handles.
- Enhancement presets (**Original**, **Grayscale**, **High-Contrast B&W**, **Color Boost**) plus brightness and contrast sliders.
- Multi-page assembly with export to **multi-page PDF**, **PNG**, or **JPG**.

### M-11 · Rust Image Resizer & Batch Converter (Rust + Axum)
- Integrated Rust + Axum microservice (`image-resizer-api/`) proxied at `/api/*` via Nginx, with automatic local browser fallback when running without Docker.
- Batch upload up to 20 images (PNG, JPEG, WebP, GIF first frame, BMP, TIFF) with custom pixel dimensions, percentage scaling, or presets (`Thumbnail` through `4K`).
- Aspect-ratio lock, 5 resize filters (`Lanczos3`, `Catmull-Rom`, `Triangle`, `Gaussian`, `Nearest`), format conversion (`WebP`, `JPEG`, `PNG`, `BMP`, `TIFF`), quality controls, per-file status, individual download, and **Download All (.ZIP)**.
- Temporary artifacts are isolated per batch with UUIDs and automatically cleaned up after `ARTIFACT_TTL_SECONDS` (default 1 hour).

---

## Architecture & Technology Stack

```mermaid
flowchart LR
    subgraph DockerBuild["Multi-Stage Docker Build"]
        A["Stage 1: rust:1.83-slim\nwasm-pack build"] -->|pkg/*.wasm + js| B["Stage 2: node:22-alpine\nVite + React + TS + Tailwind"]
        B -->|dist/| C["Stage 3: nginx:1.27-alpine\nRead-only static server"]
    end

    subgraph Browser["User Browser (100% Local)"]
        UI["React 19 + Tailwind CSS UI"]
        WASM["Rust WebAssembly Engine\n(QR matrix, validation, SVG sanitize)"]
        Canvas["Canvas / SVG / jsPDF Renderer"]
        IDB["IndexedDB Local Library"]
        SW["Service Worker (Offline PWA)"]
    end

    C -->|HTTPS / HTTP static assets| Browser
    UI --> WASM
    UI --> Canvas
    UI --> IDB
    UI --> SW
```

| Layer | Technology |
|---|---|
| **Core Engine** | Rust (`qrcode`, `serde`, `serde_json`, `wasm-bindgen`) compiled to WebAssembly |
| **Frontend** | React 19, TypeScript, Vite 6, Tailwind CSS v4, Lucide Icons |
| **Rendering & Export** | HTML5 Canvas, Vector SVG generator, `jspdf` |
| **Local Storage** | Browser IndexedDB |
| **Offline / PWA** | Web App Manifest + Service Worker |
| **Containerization** | Multi-stage Docker + Docker Compose + Nginx 1.27 Alpine |

---

## Project Structure

```text
QR_CODE_GEN/
├── Dockerfile                    # 3-stage build: Rust->WASM -> Vite -> Nginx
├── docker-compose.yml            # Production service + optional dev profile
├── nginx.conf                    # WASM MIME types, gzip, security headers, SPA fallback
├── .dockerignore
├── schemas/
│   └── configuration-v1.json     # Formal JSON Schema (Draft 2020-12) for v1.0 exports
├── rust-engine/
│   ├── Cargo.toml
│   └── src/
│       ├── lib.rs                # wasm-bindgen exports
│       ├── qr/mod.rs             # QR matrix generation
│       ├── validation/mod.rs     # Content & JSON schema validation
│       ├── logo/mod.rs           # Scanability scoring & SVG sanitization
│       └── export/mod.rs         # Vector SVG rendering
└── frontend/
    ├── package.json
    ├── vite.config.ts
    ├── index.html
    ├── public/
    │   ├── manifest.webmanifest  # PWA manifest
    │   ├── sw.js                 # Offline Service Worker
    │   └── icon.svg
    └── src/
        ├── App.tsx               # Shell, navigation & state coordination
        ├── types.ts              # Shared TypeScript models & defaults
        ├── components/           # QrPreviewPanel & ExportBar
        ├── dashboard/            # Central dashboard & local session stats
        ├── qr-generator/         # M-01 Standard QR & M-04 Design Customizer
        ├── logo-editor/          # M-03 Custom Logo & Built-in Library
        ├── social-generator/     # Social QR Generator (18 platforms + Custom)
        ├── social-profile/       # M-06 Social Profile Creator
        ├── json-manager/         # M-07 JSON Import/Export Manager
        ├── local-library/        # M-08 IndexedDB Saved Library
        ├── document-scanner/     # M-10 Local Document Scanner
        ├── settings/             # App preferences & data wipe
        └── lib/                  # qrEngine, qrRenderer, db, logos, configSchema, profileHtmlExport
```

---

## Getting Started

### Option 1: Docker Production Build (Recommended)

Compiles the Rust engine to WebAssembly, builds the frontend, and serves the app via Nginx. No local Rust or Node.js installation is required.

```bash
docker compose up --build -d
```

- App URL: **http://localhost:8080**
- Health check: **http://localhost:8080/health**
- Custom port: `APP_PORT=3000 docker compose up --build -d`
- Stop containers: `docker compose down`

### Option 2: Docker Development Mode (Hot Reload)

```bash
docker compose --profile dev up
```

- Dev server URL: **http://localhost:5173**
- Custom port: `DEV_PORT=5174 docker compose --profile dev up`

### Option 3: Local Frontend Development (Node.js 20+)

When running locally without compiling Rust/WASM, the frontend automatically falls back to its local TypeScript QR engine so every feature works out of the box.

```bash
cd frontend
npm install
npm run dev
```

Other useful frontend scripts:

```bash
npm run typecheck   # Run TypeScript compiler checks
npm run build       # Type-check + build production bundle into frontend/dist/
npm run preview     # Preview production bundle locally
```

### Option 4: Compile Rust WASM Locally (Optional)

If you have Rust and `wasm-pack` installed locally:

```bash
cd rust-engine
wasm-pack build --target web --release --out-dir ../frontend/src/wasm-pkg
```

The frontend will automatically detect `frontend/src/wasm-pkg` and display **`Rust + WASM`** as the active engine in the sidebar and dashboard.

---

## JSON Configuration Format (`v1.0`)

Configurations follow [schemas/configuration-v1.json](schemas/configuration-v1.json) and support `qr_config`, `social_profile`, and `bundle` types.

### Example Social Profile Configuration

```json
{
  "version": "1.0",
  "type": "social_profile",
  "name": "My Business",
  "profile": {
    "name": "My Business",
    "bio": "Welcome to our privacy-first business hub",
    "links": [
      { "platform": "instagram", "title": "Instagram", "url": "https://instagram.com/example", "enabled": true },
      { "platform": "whatsapp", "title": "WhatsApp", "url": "https://wa.me/8801000000000", "enabled": true },
      { "platform": "youtube", "title": "YouTube", "url": "https://youtube.com/@example", "enabled": true }
    ]
  },
  "design": {
    "foreground": "#000000",
    "background": "#FFFFFF",
    "logo_position": "center",
    "error_correction": "H"
  }
}
```

> **Backup Tip:** Because saved items live only in your browser's IndexedDB, clearing browser site data will delete them. Use **JSON Import/Export → Export All as JSON Bundle** to keep offline backups.

---

## Security & Container Hardening

- **Nginx Container**: Runs with `read_only: true`, `no-new-privileges:true`, and ephemeral `tmpfs` mounts for `/var/cache/nginx`, `/var/run`, and `/tmp`.
- **HTTP Headers**: Sets `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy: no-referrer`, and `Permissions-Policy: geolocation=(), microphone=(), camera=(self)`.
- **Input Safety**: Uploaded SVGs and imported JSON files are validated and checked for embedded `<script>` tags, `javascript:` URIs, and event handler attributes before use. Exported HTML profile pages escape all user-supplied text and restrict link protocols to `http:`, `https:`, `mailto:`, and `tel:`.

---

## Future Roadmap

- **M-10 OCR Extension**: Optional client-side WebAssembly OCR for extracting editable text from scanned documents.
- **M-11 Optional Hosted Profile & Analytics**: Separate opt-in Rust (Axum) backend for users who explicitly want hosted dynamic QR redirects or public profile URLs.
