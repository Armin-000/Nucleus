# Nucleus 3D Viewer

A Laravel-backed product viewer for the Nucleus device. The frontend shares the EcoCube Laravel API and deployment conventions, while using a product-specific presentation: React, TypeScript, Vite, React Three Fiber, Three.js, Zustand and Tailwind CSS. The water simulation and its dependencies are not included. The renderer is WebGL 2 with procedural studio reflections, a subtle optional grid, smoothly animated camera framing and light/dark themes.

## Requirements

- Node.js 24+ and npm 11+ (same as the supplied EcoCube project)
- A WebGL 2 capable browser
- Access to David's Laravel host through the authorized company LAN/VPN

## Local development

The included `.env.development.local` is for the current LAN. If it is absent after cloning the repository, copy `.env.example` to `.env.development.local`.

```dotenv
MODEL_API_UPSTREAM=http://192.168.0.230
VITE_MODEL_NAME=Nucleus
```

```bash
npm ci
npm run check:api
npm run dev
```

Open `http://localhost:3000`. Do not use the Laravel `/admin/glb-models` URL as the frontend API. The browser requests `/api/v1` and Vite proxies it to Laravel. `check:api` validates the live JSON, GLB header, node UUID metadata, and logs variant groups and available animations; it is not a browser/rendering test.

## Architecture

- `app/src/model-api/` — EcoCube API contracts, strict JSON parser, model lookup and versioned GLB cache.
- `app/scene/` — GLB loading, studio illumination, camera framing and resource cleanup.
- `app/src/engine/` — UUID registry, variant discovery, reversible explode timeline and viewer controller.
- `app/src/state/` — Zustand UI state; no backend catalog duplicated.
- `app/src/features/` — component tree, details/documents and viewer controls.
- `app/src/app/` — React application shell, rendering bridge and startup states.
- `scripts/`, `tests/`, `docs/nucleus/` — diagnostic commands, unit tests and hosting contract.

Laravel owns the model catalog, UUIDs, hierarchy, display labels, descriptions and documentation. The merged GLB supplies geometry, materials and animation tracks. No legacy local model or document paths, mock API, fallback catalog or hardcoded component IDs are shipped. Variants are discovered from GLB/API slot conventions; see [API integration](docs/nucleus/API_INTEGRATION.md).

## Verification and release

```bash
npm run test
npm run typecheck
npm run verify:deploy
```

The release output is `app/dist/`. Configure the deployment's same-origin `/api/v1` proxy separately. See [Deployment](docs/nucleus/DEPLOYMENT.md).

## Product interaction

The sidebar can be opened and closed on desktop and mobile. Its hierarchy, variant options and documents are sourced from Laravel; underscore formatting is display-only. Inspecting a part preserves its original GLB material and ghosts the surrounding visible parts; Fit view clears inspection. The grid can be switched off independently of the theme.

Explode combines the published `Explode_*` clips into one timeline; Assemble reverses it from the current progress. Only the currently chosen battery is visible. No arbitrary displacement of parts is generated. Conflicting animation channels disable the control rather than silently choose one. See the integration notes for the publication contract.

## Verification status

The previous viewer was confirmed by the operator to connect to the LAN API, load 71 components and 15 animation clips, and render the model after removal of the faulty canvas fallback. This revision keeps the API/environment/deployment configuration and removes that fallback permanently. The API and label tests are runnable without third-party dependencies. The Three.js timeline tests, full typecheck, production build and visual smoke test require installed dependencies and the actual merged model. The private Laravel host and dependency registry were not accessible in the revision environment. Run `npm run check:api`, `npm test`, `npm run typecheck`, and `npm run dev` on the company network before publishing.
