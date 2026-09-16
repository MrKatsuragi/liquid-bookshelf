import { notFound } from "next/navigation";
import { feedbackSession } from "@/lib/server/feedback-session";
import FeedbackAdmin from "@/components/feedback-admin";
export const dynamic = "force-dynamic";
export const metadata = {
  title: "Control Room · Liquid Bookshelf",
  robots: { index: false, follow: false },
};
export default async function AdminFeedbackPage() {
  const { isAdmin } = await feedbackSession();
  if (!isAdmin) notFound();
  return <FeedbackAdmin />;
}
