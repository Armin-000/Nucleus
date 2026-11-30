import type { ApiModelSummary } from "./contracts";

const CACHE_NAME = "nucleus-glb-v1";
const VERSION_HEADER = "X-Nucleus-Model-Version";
type ModelFile = Pick<ApiModelSummary, "id" | "name" | "fileUrl" | "updatedAt">;
interface ModelBytes { bytes: ArrayBuffer; fromCache: boolean }
const inFlight = new Map<string, Promise<ModelBytes>>();

function validateGlb(bytes: ArrayBuffer): ArrayBuffer {
  if (bytes.byteLength < 20) throw new Error("Incomplete GLB file.");
  const view = new DataView(bytes);
  if (view.getUint32(0, true) !== 0x46546c67 || view.getUint32(4, true) !== 2 ||
      view.getUint32(8, true) !== bytes.byteLength ||
      view.getUint32(16, true) !== 0x4e4f534a ||
      view.getUint32(12, true) > bytes.byteLength - 20) {
    throw new Error("Invalid or incomplete GLB 2.0 file.");
  }
  return bytes;
}

async function openCache(): Promise<Cache | undefined> {
  try { return await globalThis.caches?.open(CACHE_NAME); }
  catch { return undefined; }
}

async function download(model: ModelFile, refresh: boolean): Promise<ModelBytes> {
  // A missing revision cannot establish freshness. Do not reuse or persist it.
  const version = model.updatedAt ? JSON.stringify([model.id, model.fileUrl, model.updatedAt]) : null;
  // A stable slot per catalog name also replaces a previous UUID after reimport.
  const slot = new URL(`/__nucleus_glb_cache__/${encodeURIComponent(model.name.trim().toLowerCase())}`, model.fileUrl).href;
  const cache = version ? await openCache() : undefined;
  if (cache && !refresh) {
    try {
      const stored = await cache.match(slot);
      if (stored?.headers.get(VERSION_HEADER) === version) {
        try { return { bytes: validateGlb(await stored.arrayBuffer()), fromCache: true }; }
        catch { /* A damaged entry is replaced after a successful download. */ }
      }
    } catch { /* Storage failure must not stop the viewer. */ }
  }
  // The API has already supplied the current revision. Bypass the HTTP cache
  // so an unchanged file URL cannot return an earlier binary.
  const response = await fetch(model.fileUrl, { cache: "no-store", signal: AbortSignal.timeout(60_000) });
  if (!response.ok) throw new Error(`GLB request failed (HTTP ${response.status}).`);
  const bytes = validateGlb(await response.arrayBuffer());
  if (cache && version) {
    try {
      // One entry per model name; put replaces the previous revision atomically.
      await cache.put(slot, new Response(bytes, { headers: {
        "Content-Type": "model/gltf-binary", [VERSION_HEADER]: version,
      } }));
    } catch { /* Quota, private mode, or unavailable storage: use network bytes. */ }
  }
  return { bytes, fromCache: false };
}

function acquire(model: ModelFile, refresh: boolean): Promise<ModelBytes> {
  const key = JSON.stringify([model.id, model.name, model.fileUrl, model.updatedAt, refresh]);
  const pending = inFlight.get(key);
  if (pending) return pending;
  const task = download(model, refresh).finally(() => inFlight.delete(key));
  inFlight.set(key, task);
  return task;
}

/** Decode cached bytes; if they fail to parse, retry the authoritative file once. */
export async function loadVersionedGlb<T>(
  model: ModelFile,
  parse: (bytes: ArrayBuffer) => Promise<T>,
): Promise<T> {
  const result = await acquire(model, false);
  try { return await parse(result.bytes); }
  catch (error) {
    if (!result.fromCache) throw error;
    const fresh = await acquire(model, true);
    return parse(fresh.bytes);
  }
}
