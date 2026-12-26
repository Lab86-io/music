const MAX_WAIT_MS = 15_000;

function retryDelay(response: Response, attempt: number): number {
  const header = response.headers?.get("retry-after");
  const seconds = header ? Number(header) : NaN;
  if (Number.isFinite(seconds) && seconds >= 0) return seconds * 1000;
  return 1000 * 2 ** attempt;
}

/**
 * fetch() that waits and retries when a service answers 429 or 503. Gives the
 * last response back when the wait would be too long or the retries run out.
 */
export async function fetchWithRetry(
  url: string,
  init?: RequestInit,
  retries = 3
): Promise<Response> {
  for (let attempt = 0; ; attempt++) {
    const response = await fetch(url, init);
    if (response.status !== 429 && response.status !== 503) return response;
    const wait = retryDelay(response, attempt);
    if (attempt >= retries || wait > MAX_WAIT_MS) return response;
    await new Promise((resolve) => setTimeout(resolve, wait));
  }
}
