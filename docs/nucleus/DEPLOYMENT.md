# Deployment

Use Node.js 24 and npm 11. Run `npm ci` and `npm run verify:deploy` from the repository root, then publish the contents of `app/dist/` to the frontend host. Do not deploy the source folder, local environment files or `node_modules`.

`.env.development.local` is development only. `.env.production` contains `VITE_MODEL_SLUG=nucleus`; `MODEL_API_UPSTREAM` is intentionally blank pending confirmation of the public Laravel origin. Set the confirmed HTTPS origin there (or in the shell) for `npm run preview`. A production Vite build itself does not need the upstream value because the browser only uses `/api/v1`.

The static production host must forward `/api/v1/*` to the authorized public Laravel origin, preserving slug-based JSON and GLB endpoints and UUID-based document endpoints. This must be configured on the web server; Vite's development proxy is not embedded in static output. Do not expose the private LAN IP in `VITE_` variables or use the admin login as an API endpoint. Apply the server's authentication and access policy; the frontend currently follows EcoCube's public API contract, with no admin credentials.

## Smoke test on the company network

1. `npm run check:api`: confirm `Nucleus`, slug `nucleus`, returned UUID, component mapping, variant groups (including exactly one default per group), `Paint_black` coverage and GLB animation names.
2. `npm run dev`: verify model renders, only one battery option is visible, sidebar hierarchy matches Filament, details and files open, selecting a mesh identifies the same UUID, camera and both grid themes work.
3. Verify the default battery matches Laravel `isDefault` (currently Long); switch each battery and Black/Brown/Beige, including during Explode/Assemble, and verify that the intended paint changes while other materials remain unchanged. Verify model refresh after Laravel reimport and cache revision changes.
4. `npm run verify:deploy` then check the built preview on the confirmed upstream.
5. Test the production reverse proxy and browser at the actual public origin.
