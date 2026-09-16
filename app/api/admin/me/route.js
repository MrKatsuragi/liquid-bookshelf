import { feedback } from "@/lib/server/feedback";
export const dynamic = "force-dynamic";
export async function GET() {
  return feedback.me();
}
