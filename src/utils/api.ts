/**
 * Safely calls a backend API route and parses JSON responses without exposing
 * raw SyntaxError / JSON parsing errors when a proxy, timeout, or server returns
 * plain text, HTML, or an empty body.
 */
export async function readApiJson<T>(res: Response, fallbackMessage: string): Promise<T> {
  const contentType = (res.headers.get("content-type") || "").toLowerCase();
  let rawText = "";

  try {
    rawText = await res.text();
  } catch {
    throw new Error("Connection interrupted while reading the server response. Please try again.");
  }

  const trimmed = rawText.trim();

  if (!trimmed) {
    if (res.status === 504 || res.status === 408) {
      throw new Error("The AI request timed out. Try with shorter text or fewer papers at once.");
    }
    if (res.status >= 500) {
      throw new Error("The server could not finish processing your request. Please try again in a moment.");
    }
    if (!res.ok) {
      throw new Error(fallbackMessage);
    }
    throw new Error("Received an empty response from the server. Please try again.");
  }

  const looksJson = contentType.includes("application/json") || trimmed.startsWith("{") || trimmed.startsWith("[");

  if (!looksJson) {
    if (res.status === 413) {
      throw new Error("The uploaded content is too large to process at once. Try smaller files or fewer papers.");
    }
    if (res.status === 429) {
      throw new Error("Too many requests right now. Please wait a moment and try again.");
    }
    if (res.status === 504 || res.status === 408 || /timeout|timed out/i.test(trimmed)) {
      throw new Error("The analysis took too long and timed out. Please try again or upload fewer papers at once.");
    }
    if (res.status === 502 || res.status === 503) {
      throw new Error("The server is temporarily unavailable. Please wait a few seconds and try again.");
    }
    if (res.status === 404 || /cannot\s+(get|post)|not found/i.test(trimmed)) {
      throw new Error("The analysis service endpoint could not be reached. Please refresh the page and try again.");
    }
    throw new Error(fallbackMessage);
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    throw new Error("The server returned an incomplete or unreadable response. Please try again.");
  }

  if (!res.ok) {
    const serverError =
      parsed &&
      typeof parsed === "object" &&
      "error" in parsed &&
      typeof (parsed as { error?: unknown }).error === "string"
        ? (parsed as { error: string }).error
        : "";
    throw new Error(serverError || fallbackMessage);
  }

  return parsed as T;
}

export function formatNetworkError(err: unknown, fallbackMessage: string): string {
  if (err instanceof DOMException && err.name === "AbortError") {
    return "The request took too long and was cancelled. Please try again.";
  }
  if (err instanceof TypeError && /fetch|network/i.test(err.message)) {
    return "Network error: please check your internet connection and try again.";
  }
  if (err instanceof Error) {
    const msg = err.message;
    // Never expose raw technical JSON parsing errors to students
    if (/unexpected token|not valid json|json\.parse|syntaxerror/i.test(msg)) {
      return fallbackMessage;
    }
    return msg || fallbackMessage;
  }
  return fallbackMessage;
}
