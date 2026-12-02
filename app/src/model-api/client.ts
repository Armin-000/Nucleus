import { parseModel } from "./parse.ts";
import { SLUG_PATTERN, type ApiModel } from "./contracts.ts";

export interface ModelApiOptions {
  baseUrl: string;
  /** Stable public model identifier supplied by Laravel. */
  modelSlug: string;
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

/** Preserve HTTP status for API diagnostics. */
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
  private readonly modelSlug: string;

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
    this.modelSlug = options.modelSlug.trim();
    if (!SLUG_PATTERN.test(this.modelSlug)) {
      throw new ModelApiError("VITE_MODEL_SLUG must be a lowercase URL slug (letters, digits and hyphens).");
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
        cache: "no-store", // Always request current model metadata.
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

  /** Resolve the current published model directly by its stable slug. */
  async loadModel(signal?: AbortSignal): Promise<ApiModel> {
    const path = `models/${encodeURIComponent(this.modelSlug)}`;
    const model = parseModel(await this.get(path, signal), this.baseUrl.href);
    if (model.slug !== this.modelSlug) {
      throw new ModelApiError(`Backend returned slug '${model.slug}' when '${this.modelSlug}' was requested.`);
    }
    return {
      ...model,
      fileUrl: this.sameOriginAssetUrl(model.fileUrl, `${path}/file`),
      components: model.components.map((component) => ({
        ...component,
        documents: component.documents.map((document) => ({
          ...document,
          url: this.sameOriginAssetUrl(document.url, `documents/${document.id}/file`),
        })),
      })),
    };
  }
}
