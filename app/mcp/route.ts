import { createMcpHandler } from "@modelcontextprotocol/server";
import { createMusicMcpServer } from "@/lib/mcp-server";
import { SITE_URL } from "@/lib/seo";

const handler = createMcpHandler(createMusicMcpServer);

export function POST(request: Request) {
  return handler.fetch(request);
}

export function GET(request: Request) {
  // A person who opens the address in a browser wants the instructions.
  if (request.headers.get("accept")?.includes("text/html")) {
    return Response.redirect(`${SITE_URL}/mcp-server`, 307);
  }
  return handler.fetch(request);
}
