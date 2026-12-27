import { handleImport } from "@/lib/import/http";

/** Import tracks into the connected account as a new private playlist. */
export async function POST(request: Request) {
  return handleImport(request, "spotify");
}
