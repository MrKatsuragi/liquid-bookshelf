import { feedback } from "@/lib/server/feedback";
export const runtime = "nodejs";
export async function POST(request, { params }) {
  return feedback.submit(request, (await params).kind);
}
