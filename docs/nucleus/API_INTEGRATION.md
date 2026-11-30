# Laravel API integration

The API contract is the same as the supplied EcoCube project:

| Endpoint | Responsibility |
| --- | --- |
| `GET /api/v1/models` | Find exactly one configured model by name and resolve current UUID |
| `GET /api/v1/models/{uuid}` | Model metadata, components, parent UUIDs and documents |
| `GET /api/v1/models/{uuid}/file` | Current merged GLB |
| `GET /api/v1/documents/{uuid}/file` | Linked component document |

Responses use the Laravel `{ data: ... }` envelope and camelCase fields from EcoCube. The frontend does not use Filament admin endpoints. Model names are matched case-insensitively; missing or duplicate model names fail explicitly. A stale detail 404 triggers one catalog refresh. All file URLs must match the expected route and are rebased through the same-origin proxy. `VITE_MODEL_NAME` is required; no fixed model UUID is necessary.

`ModelComponentRegistry` associates glTF node and primitive indices with the backend component UUID. Node `extras.componentId` must match the API node component UUID. Duplicate bindings, missing nodes, UUID mismatches and invalid hierarchy are errors rather than reasons to guess identities. Sidebar and raycast actions refer to UUIDs, not mesh names or ephemeral Three.js object UUIDs.

## Variants

The current admin screenshot shows `Battery_Slot` and three battery choices. Because the merged GLB and actual JSON response were unavailable during this migration, the viewer uses a documented generic convention rather than fixed battery IDs:

- A non-primitive component whose `nodeName` ends in `_Slot` (or whose GLB node contains `extras.variantGroup: true` or a display-label string) is treated as a mutually exclusive slot if it has at least two direct non-primitive API children.
- Each direct child is an option, named using its Laravel display name. All show/hide operations use the option UUID. Other sibling options stay hidden, even when the component tree is expanded or reset.
- The default is the GLB slot's optional `extras.defaultVariant` (option UUID or exact `nodeName`), otherwise the first option in API order. If David requires a particular initial battery, author the default in the GLB.
- The same mechanism supports a color slot if the merged model represents color variants as separate child nodes. The current screenshot does not establish a color slot. If the merged model uses `KHR_materials_variants` or another material-only convention, that integration must be added after confirming its format. The frontend does not fabricate colors or assign arbitrary material overrides.

Animations are sourced exclusively from GLB animation clips. The published `Explode_*` clips are combined into a single reversible timeline. All tracks retain their original keyframes and relative timing; the longest clip defines the common duration, and shorter tracks hold their final pose. Duplicate identical tracks are deduplicated; conflicting channels disable the control and expose a diagnostic. Assemble reverses the timeline, with no synthetic offsets. Parts that have no authored animation remain in place. Variant visibility is independent of animation playback. For a full-device explosion, author tracks for every part that should move. The browser test must confirm the complete merged file.

## Cache

Metadata is always fetched live. The GLB is cached in browser Cache Storage by model name and version (`id`, file URL, `updatedAt`); a missing revision forces network loading. A decode failure of cached bytes triggers one fresh download. The Laravel revision must change on GLB replacement. The Clear model cache button on startup error removes only this viewer's GLB cache. Cache Storage is not an offline catalog and does not replace authorization.
