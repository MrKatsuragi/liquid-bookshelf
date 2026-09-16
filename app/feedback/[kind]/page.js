import { notFound, redirect } from "next/navigation";
import { feedbackSession } from "@/lib/server/feedback-session";
import FeedbackForm from "@/components/feedback-form";
export const dynamic = "force-dynamic";
export default async function FeedbackPage({ params }) {
  const { kind } = await params;
  if (!["bug", "idea"].includes(kind)) notFound();
  const { user } = await feedbackSession();
  if (!user || user.is_anonymous) redirect("/");
  return <FeedbackForm kind={kind === "bug" ? "bugs" : "ideas"} />;
}
