import { parseModel, parseModelList } from "./parse.ts";
import type { ApiModel, ApiModelSummary } from "./contracts.ts";

export interface ModelApiOptions {
  baseUrl: string;
  /** Unique public model name until Laravel exposes a stable machine-readable slug. */
  modelName: string;
  fetchImpl?: typeof fetch;
}

export class ModelApiError extends Error {
  readonly cause?: unknown;
  constructor(message: string, cause?: unknown) {
    super(message);
    this.cause = cause;
    this.name = "ModelApiError";
  }
}

/** Preserve HTTP status so a stale model UUID can be retried precisely once. */
export class ModelApiHttpError extends ModelApiError {
  readonly status: number;
  readonly path: string;
  constructor(status: number, path: string) {
    const explanation = status >= 500
      ? " Check MODEL_API_UPSTREAM and whether Laravel is reachable from the Vite host."
      : "";
    super(`Model API returned HTTP ${status} for ${path}.${explanation}`);
    this.name = "ModelApiHttpError";
    this.status = status;
    this.path = path;
  }
}

const METADATA_REQUEST_TIMEOUT_MS = 12_000;

/** Laravel owns the catalog, component hierarchy and documents. */
export class ModelApiClient {
  private readonly baseUrl: URL;
  private readonly fetchImpl: typeof fetch;
  private readonly modelName: string;

  constructor(options: ModelApiOptions) {
    const configured = options.baseUrl.trim();
    try {
      const origin = typeof window === "undefined" ? undefined : window.location.origin;
      this.baseUrl = new URL(`${configured.replace(/\/+$/, "")}/`, origin);
    } catch {
      throw new ModelApiError("Invalid model API base URL; expected the same-origin /api/v1 route.");
    }
    if (!["http:", "https:"].includes(this.baseUrl.protocol)) {
      throw new ModelApiError("Model API must use HTTP(S).");
    }
    this.modelName = options.modelName.trim();
    if (!this.modelName) {
      throw new ModelApiError("VITE_MODEL_NAME must be a nonempty model name.");
    }
    // Keep browser fetch bound to its global receiver (prevents Illegal invocation).
    this.fetchImpl = options.fetchImpl ?? globalThis.fetch.bind(globalThis);
  }

  private async get(path: string, signal?: AbortSignal): Promise<unknown> {
    const url = new URL(path, this.baseUrl);
    const timeoutSignal = AbortSignal.timeout(METADATA_REQUEST_TIMEOUT_MS);
    const requestSignal = signal ? AbortSignal.any([signal, timeoutSignal]) : timeoutSignal;
    let response: Response;
    try {
      response = await this.fetchImpl(url.href, {
        signal: requestSignal,
        cache: "no-store", // Never reuse a catalog from before a Laravel reimport.
        headers: { Accept: "application/json" },
      });
    } catch (cause) {
      if (signal?.aborted) throw cause;
      if (timeoutSignal.aborted) {
        throw new ModelApiError(
          `Timed out requesting ${url.pathname} after ${METADATA_REQUEST_TIMEOUT_MS / 1000}s. Check the LAN/VPN connection to Laravel and the Vite proxy.`,
          cause,
        );
      }
      throw new ModelApiError(
        `Cannot reach model API at ${url.origin} for ${url.pathname}. Check MODEL_API_UPSTREAM, the Laravel server and network access.`,
        cause,
      );
    }
    if (!response.ok) throw new ModelApiHttpError(response.status, url.pathname);
    try {
      return await response.json();
    } catch (cause) {
      throw new ModelApiError(`Model API returned invalid JSON at ${url.pathname}.`, cause);
    }
  }

  /** Match exactly one model by its configured name, never by array order. */
  private async findModel(signal?: AbortSignal): Promise<ApiModelSummary> {
    const catalog = parseModelList(await this.get("models", signal), this.baseUrl.href);
    const configured = this.modelName.toLocaleLowerCase("en");
    const matches = catalog.filter((model) => model.name.trim().toLocaleLowerCase("en") === configured);
    if (matches.length === 0) {
      throw new ModelApiError(
        `Model '${this.modelName}' is not published in Laravel. Available models: ${catalog.map((item) => item.name).join(", ") || "none"}. Check VITE_MODEL_NAME.`,
      );
    }
    if (matches.length > 1) {
      throw new ModelApiError(
        `Laravel returned ${matches.length} models named '${this.modelName}'. Ask the backend maintainer for a stable, unique model slug; refusing to choose arbitrarily.`,
      );
    }
    return matches[0];
  }

  /**
   * Laravel may return file URLs pointing at its own APP_URL (192.168.x.x).
   * Accept only documented routes and rebase them to our same-origin proxy.
   */
  private sameOriginAssetUrl(source: string, expectedPath: string): string {
    const sourceUrl = new URL(source);
    const destination = new URL(expectedPath, this.baseUrl);
    if (sourceUrl.pathname !== destination.pathname) {
      throw new ModelApiError(`Unexpected backend asset path: ${sourceUrl.pathname}.`);
    }
    return destination.href;
  }

  private async loadSelectedModel(summary: ApiModelSummary, signal?: AbortSignal): Promise<ApiModel> {
    const id = summary.id;
    const model = parseModel(await this.get(`models/${id}`, signal), this.baseUrl.href);
    if (model.id !== id) {
      throw new ModelApiError(`Backend returned model ${model.id} when ${id} was requested.`);
    }
    if (model.name.trim().toLocaleLowerCase("en") !== this.modelName.toLocaleLowerCase("en")) {
      throw new ModelApiError(
        `Backend returned '${model.name}' for '${this.modelName}'. The catalog and model details are inconsistent.`,
      );
    }
    return {
      ...model,
      fileUrl: this.sameOriginAssetUrl(model.fileUrl, `models/${id}/file`),
      components: model.components.map((component) => ({
        ...component,
        documents: component.documents.map((document) => ({
          ...document,
          url: this.sameOriginAssetUrl(document.url, `documents/${document.id}/file`),
        })),
      })),
    };
  }

  /** Re-resolve after a reimport; retry only a stale detail 404 and only once. */
  async loadModel(signal?: AbortSignal): Promise<ApiModel> {
    const initial = await this.findModel(signal);
    try {
      return await this.loadSelectedModel(initial, signal);
    } catch (error) {
      if (!(error instanceof ModelApiHttpError) || error.status !== 404) throw error;
      const current = await this.findModel(signal);
      if (current.id === initial.id) {
        throw new ModelApiError(
          `Laravel lists '${this.modelName}' (${current.id}), but its detail endpoint returns HTTP 404 even after refreshing the catalog. Check the Laravel import.`,
          error,
        );
      }
      return this.loadSelectedModel(current, signal);
    }
  }
}
