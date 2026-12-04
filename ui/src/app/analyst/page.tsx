import type { Metadata } from "next";
import { AnalystReview } from "@/components/AnalystReview";

export const metadata: Metadata = { title: "VigiLoop – analyst review (demo)" };

export default function AnalystPage() {
  return <AnalystReview />;
}
