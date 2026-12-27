const NVIDIA_IMAGE_ENDPOINT =
  "https://ai.api.nvidia.com/v1/genai/qwen/qwen-image";

export class NvidiaApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = "NvidiaApiError";
  }
}

function getProviderMessage(body: unknown): string | undefined {
  if (!body || typeof body !== "object") return undefined;

  const record = body as Record<string, unknown>;
  for (const key of ["message", "detail", "error"]) {
    const value = record[key];
    if (typeof value === "string") return value;
    if (value && typeof value === "object" && "message" in value) {
      const message = value.message;
      if (typeof message === "string") return message;
    }
  }

  return undefined;
}

export async function generateNvidiaImage(
  prompt: string,
  width: number,
  height: number,
): Promise<string> {
  const apiKey = process.env.NVIDIA_API_KEY?.trim();
  if (!apiKey) {
    throw new NvidiaApiError(
      503,
      "NVIDIA_API_KEY is missing. Add your NVIDIA API key to Backend/.env.",
    );
  }

  const response = await fetch(NVIDIA_IMAGE_ENDPOINT, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      Accept: "application/json",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      prompt,
      width,
      height,
      steps: 20,
    }),
    signal: AbortSignal.timeout(60_000),
  });
  const body: unknown = await response.json().catch(() => undefined);

  if (!response.ok) {
    const message =
      response.status === 429
        ? "NVIDIA's free image API is busy. Please wait and try again."
        : response.status === 404
          ? "NVIDIA returned HTTP 404 for Qwen-Image. Confirm this model is available to your account; hosted image endpoints may require NVIDIA to enable Public API Endpoints access."
        : response.status === 401
          ? "NVIDIA returned HTTP 401: the API key is invalid, revoked, or copied incorrectly. Replace NVIDIA_API_KEY with a new key and restart the backend."
          : response.status === 403
            ? "NVIDIA returned HTTP 403: this key is not authorized for Qwen-Image. Sign in to NVIDIA Build, accept the model/API terms, and confirm endpoint access."
            : getProviderMessage(body) ||
              `NVIDIA image generation returned HTTP ${response.status}`;
    throw new NvidiaApiError(response.status, message);
  }

  if (!body || typeof body !== "object" || !("artifacts" in body)) {
    throw new Error("NVIDIA image generation returned an invalid response");
  }

  const artifacts = body.artifacts;
  if (!Array.isArray(artifacts) || artifacts.length === 0) {
    throw new Error("NVIDIA image generation returned no image");
  }

  const image = artifacts[0];
  if (!image || typeof image !== "object") {
    throw new Error("NVIDIA image generation returned an invalid image");
  }

  if (image.finishReason === "CONTENT_FILTERED") {
    throw new Error(
      "NVIDIA's Qwen-Image safety filter rejected this request or image. Please try a different prompt.",
    );
  }
  if (image.finishReason !== "SUCCESS" || typeof image.base64 !== "string") {
    throw new Error("NVIDIA image generation did not complete successfully");
  }

  return `data:image/jpeg;base64,${image.base64}`;
}
