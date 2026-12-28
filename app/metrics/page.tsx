import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { loadMetrics } from "@/lib/metrics";
import { canSeeMetrics } from "@/lib/metrics-access";
import { MetricsDashboard } from "./dashboard";

export const metadata: Metadata = {
  title: "Search metrics",
  robots: { index: false, follow: false },
};

export default async function MetricsPage() {
  // proxy.ts asks for the password. Check it here too, next to the data.
  if (!canSeeMetrics((await headers()).get("authorization"))) notFound();
  return <MetricsDashboard metrics={await loadMetrics()} />;
}
