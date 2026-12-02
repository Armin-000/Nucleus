import { ModelApiClient } from "./client";
import type { ApiModel } from "./contracts";

/** All environments use the same-origin API route. */
export async function loadBackendModel(signal?: AbortSignal): Promise<ApiModel> {
  return new ModelApiClient({
    baseUrl: "/api/v1",
    // Model identity must be deployment-configured; never guess a model.
    modelSlug: import.meta.env.VITE_MODEL_SLUG ?? "",
  }).loadModel(signal);
}
