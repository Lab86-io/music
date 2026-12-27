import type { ImportResult, ProgressTrack } from "./import/types";

export interface ImportProgress {
  current: number;
  total: number;
  track?: ProgressTrack;
}

const LOST_CONNECTION =
  "The connection was lost before the import finished. Check your library before you try again.";

/**
 * Start an import and follow its server-sent events. Resolves with the
 * finished import; rejects with a message to show when there isn't one.
 */
export async function streamImport(
  url: string,
  body: unknown,
  onProgress: (progress: ImportProgress) => void,
  signal?: AbortSignal
): Promise<ImportResult> {
  let response: Response;
  try {
    response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "text/event-stream" },
      body: JSON.stringify(body),
      signal,
    });
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new Error("Couldn't reach Lab86 Music. Check your connection and try again.");
  }
  if (!response.ok || !response.body) {
    const data = await response.json().catch(() => null);
    throw new Error(data?.error ?? "Import failed. Please try again.");
  }

  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "";
  while (true) {
    let chunk;
    try {
      chunk = await reader.read();
    } catch (error) {
      if (signal?.aborted) throw error;
      throw new Error(LOST_CONNECTION);
    }
    if (chunk.done) throw new Error(LOST_CONNECTION);

    buffer += chunk.value;
    const messages = buffer.split("\n\n");
    buffer = messages.pop() ?? "";
    for (const message of messages) {
      const event = /^event: (.*)$/m.exec(message)?.[1];
      const data = /^data: (.*)$/m.exec(message)?.[1];
      if (!data) continue;
      const payload = JSON.parse(data);
      if (event === "init") onProgress({ current: 0, total: payload.total });
      else if (event === "progress") onProgress(payload);
      else if (event === "complete") return payload;
      else if (event === "error") throw new Error(payload.error);
    }
  }
}
