import { handleCoverMaintenance } from "@/lib/server/cover-maintenance";

export const dynamic = "force-dynamic";
// A batch downloads and re-encodes a few large images.
export const maxDuration = 60;

export async function GET(request) {
  return handleCoverMaintenance(request);
}

export async function POST(request) {
  return handleCoverMaintenance(request);
}
