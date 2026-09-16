import { feedback } from "@/lib/server/feedback";
export const dynamic = "force-dynamic";
export async function GET(request, { params }) {
  const { kind, id } = await params;
  return feedback.detail(request, kind, id);
}
export async function PATCH(request, { params }) {
  const { kind, id } = await params;
  return feedback.update(request, kind, id);
}
