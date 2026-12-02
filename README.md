# Nucleus 3D Viewer

A Laravel-backed product viewer for the Nucleus device. The frontend shares the Laravel deployment conventions used by EcoCube, while using a product-specific presentation: React, TypeScript, Vite, React Three Fiber, Three.js, Zustand and Tailwind CSS. The water simulation and its dependencies are not included. The renderer is WebGL 2 with procedural studio reflections, a subtle optional grid, smoothly animated camera framing and light/dark themes.

## Requirements

- Node.js 24+ and npm 11+ (same as the supplied EcoCube project)
- A WebGL 2 capable browser
- Access to David's Laravel host through the authorized company LAN/VPN

## Local development

The included `.env.development.local` is for the current LAN. If it is absent after cloning the repository, copy `.env.example` to `.env.development.local`.

```dotenv
MODEL_API_UPSTREAM=http://your-laravel-host
VITE_MODEL_SLUG=nucleus
```

```bash
npm ci
npm run check:api
npm run dev
```

Set the actual authorized Laravel origin in `.env.development.local`. `VITE_MODEL_SLUG` identifies the published product, not its display name or current model UUID. Restart Vite after changing environment variables and rebuild for production. The viewer fetches `GET /api/v1/models/nucleus` directly; no catalog lookup is necessary.

Open `http://localhost:3000`. Do not use the Laravel `/admin/glb-models` URL as the frontend API. The browser requests `/api/v1` and Vite proxies it to Laravel. `check:api` validates the live JSON, GLB header, node UUID metadata, and logs variant groups and available animations; it is not a browser/rendering test.

## Architecture

- `app/src/model-api/` — Laravel API contracts, strict JSON parser, direct slug lookup and versioned GLB cache.
- `app/scene/` — GLB loading, studio illumination, camera framing and resource cleanup.
- `app/src/engine/` — UUID registry, API-driven variant mapping, reversible explode timeline and viewer controller.
- `app/src/state/` — Zustand UI state; no backend catalog duplicated.
- `app/src/features/` — component tree, details/documents and viewer controls.
- `app/src/app/` — React application shell, rendering bridge and startup states.
- `scripts/`, `tests/`, `docs/nucleus/` — diagnostic commands, unit tests and hosting contract.

Laravel owns the model catalog, UUIDs, hierarchy, display labels, descriptions and documentation. The merged GLB supplies geometry, materials and animation tracks. No legacy local model or document paths, mock API, fallback catalog or hardcoded component IDs are shipped. Battery variants, their labels and default selection come from Laravel `variants`; see [API integration](docs/nucleus/API_INTEGRATION.md). The three product paint colors are intentionally frontend-owned (see below).

## Verification and release

```bash
npm run test
npm run typecheck
npm run verify:deploy
```

The release output is `app/dist/`. Configure the deployment's same-origin `/api/v1` proxy separately. See [Deployment](docs/nucleus/DEPLOYMENT.md).

## Product interaction

The sidebar can be opened and closed on desktop and mobile. Its hierarchy, variant options and documents are sourced from Laravel; underscore formatting is display-only. Inspecting a part preserves its current configured material and ghosts the surrounding visible parts; Fit view clears inspection. The grid can be switched off independently of the theme.

Explode combines the published `Explode_*` clips into one timeline; Assemble reverses it from the current progress. Only the currently chosen battery is visible. No arbitrary displacement of parts is generated. Conflicting animation channels disable the control rather than silently choose one. See the integration notes for the publication contract.

### Product colors

Black (default), Brown and Beige are defined in `app/src/engine/ModelColors.ts` using the original Nucleus linear RGB factors. Black restores the actual loaded GLB color. The color selector appears only if a supported `Paint_black` material exists. It changes the base color of matching standard/physical materials, including hidden battery options; geometry, UUIDs, roughness, metalness and animation tracks remain unchanged. No extra GLB download is needed. This is a frontend product policy, independent of Laravel `variants` and `KHR_materials_variants`. If the paint material is renamed or replaced, update the agreed material contract before publishing.

## Verification status

Run `npm run check:api` against the company API to validate the current model, component UUID mapping, explicit variant defaults, paint material availability and animation metadata. Run `npm run verify:deploy` for type checking, automated tests and production artifact verification. Finally use the browser smoke test in [Deployment](docs/nucleus/DEPLOYMENT.md) to verify actual geometry, camera and user interactions. Unit tests alone do not verify the live Laravel instance or visual output.
