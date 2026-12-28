import { NextResponse, type NextRequest } from "next/server";
import { canSeeMetrics } from "@/lib/metrics-access";

export const config = { matcher: "/metrics" };

/** Asks for the password before the private metrics page. */
export function proxy(request: NextRequest) {
  if (!process.env.METRICS_PASSWORD) return new NextResponse("Not found", { status: 404 });
  if (canSeeMetrics(request.headers.get("authorization"))) return NextResponse.next();
  return new NextResponse("Password required", {
    status: 401,
    headers: { "WWW-Authenticate": 'Basic realm="Metrics", charset="UTF-8"' },
  });
}
