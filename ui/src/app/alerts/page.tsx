import type { Metadata } from "next";
import { AlertsFeed } from "@/components/AlertsFeed";

export const metadata: Metadata = { title: "VigiLoop – current scam warnings" };

export default function AlertsPage() {
  return <AlertsFeed />;
}
