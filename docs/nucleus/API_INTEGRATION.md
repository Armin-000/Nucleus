# Laravel API integration

The current Laravel API identifies published models by their stable slug:

| Endpoint | Responsibility |
| --- | --- |
| `GET /api/v1/models` | Optional catalog; not requested by this viewer |
| `GET /api/v1/models/{slug}` | Model metadata, components, parent UUIDs, documents and variants |
| `GET /api/v1/models/{slug}/file` | Current merged GLB |
| `GET /api/v1/documents/{uuid}/file` | Linked component document |

Responses use the Laravel `{ data: ... }` envelope and camelCase fields. The frontend does not use Filament admin endpoints. The configured slug is validated and requested directly; the returned slug must match exactly. A 404 is reported without a fallback to names, UUIDs or the catalog. Display names and model UUIDs may change without a frontend rebuild, as long as Laravel preserves the slug. All file URLs must match the expected route and are rebased through the same-origin proxy. `VITE_MODEL_SLUG` is required; no fixed model UUID is necessary.

`ModelComponentRegistry` associates glTF node and primitive indices with the backend component UUID. Node `extras.componentId` must match the API node component UUID. Duplicate bindings, missing nodes, UUID mismatches and invalid hierarchy are errors rather than reasons to guess identities. Sidebar and raycast actions refer to UUIDs, not mesh names or ephemeral Three.js object UUIDs.

## Variants

Laravel is authoritative for mutually exclusive component variants. The model detail resource includes `variants`, normally a list of groups; the parser also accepts a single group object and normalizes it to a list. A model with no component variants must return `[]`. Missing, null or invalid configuration is an error (there is no name-based fallback).

Each group contains `slotComponentId` (node UUID), `slotName` (display label), and `options`. Each option contains `label`, `componentId` (direct non-primitive child UUID of the slot) and boolean `isDefault`. Each nonempty group must have exactly one default. Slot and option UUIDs must exist in the component hierarchy and resolve in the GLB registry. Duplicate slots and duplicate options are rejected.

For the current Nucleus publication, Laravel supplies `Battery_Slot` with `disposable`, `long` (default) and `short`. The frontend keeps the order and labels from the API, formats labels for display only, and uses the supplied UUIDs for visibility and selection. Unlisted components are not inferred to be options. GLB `_Slot` names, `extras.variantGroup` and `extras.defaultVariant` do not override the API. Ensure all mutually exclusive battery nodes are listed before publishing.

## Product paint colors

Color is deliberately a separate frontend-owned configuration, not a component variant. The current GLB uses `Paint_black` on the intended exterior parts (including all three battery alternatives). `ModelColors.ts` contains the Black, Brown and Beige palette in linear RGB; `ColorSelector.tsx` exposes it only when the matching material exists. Black restores the exact original base color; the other two choices change only the base color. Shared materials are deduplicated and hidden battery variants are updated as well. The material name is the agreed asset convention, not a UUID or a Laravel color field. No `KHR_materials_variants` extension, duplicated geometry, new GLB download or backend change is required. Check the paint-material coverage after reimport; the runtime does not infer a replacement material.

## Animations

Animations are sourced exclusively from GLB animation clips. The published `Explode_*` clips are combined into a single reversible timeline. All tracks retain their original keyframes and relative timing; the longest clip defines the common duration, and shorter tracks hold their final pose. Duplicate identical tracks are deduplicated; conflicting channels disable the control and expose a diagnostic. Assemble reverses the timeline, with no synthetic offsets. Parts that have no authored animation remain in place. Variant visibility is independent of animation playback. For a full-device explosion, author tracks for every part that should move. The browser test must confirm the complete merged file.

## Cache

Metadata is always fetched live. The GLB is cached in browser Cache Storage by model slug and version (`slug`, `id`, file URL, `updatedAt`); a missing revision forces network loading. A decode failure of cached bytes triggers one fresh download. The Laravel revision must change on GLB replacement. The Clear model cache button on startup error removes only this viewer's GLB cache. Cache Storage is not an offline catalog and does not replace authorization.
