import { feedback } from "@/lib/server/feedback";
export const dynamic = "force-dynamic";
export async function GET(request, { params }) {
  return feedback.list(request, (await params).kind);
}
