import type { Metadata } from "next";
import { ThreatTrends } from "@/components/trends/ThreatTrends";

export const metadata: Metadata = { title: "VigiLoop – agency trends (analyst demo)" };

export default function TrendsPage() {
  return <ThreatTrends />;
}
