const HOUR_MS = 60 * 60 * 1000;

/** Runs once when the server starts, so the metrics need no separate cron service. */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs" || process.env.NODE_ENV !== "production") return;
  if (process.env.NEXT_PHASE === "phase-production-build") return;
  const { syncMetrics } = await import("@/lib/metrics");
  // Let the new version pass its health check first.
  setTimeout(syncMetrics, 60 * 1000).unref();
  setInterval(syncMetrics, HOUR_MS).unref();
}
