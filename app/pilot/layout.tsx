import type { Metadata } from "next";
import "./study.css";
export const metadata: Metadata = {
  title: "One Small Update · Quote check",
  description:
    "Compare two ways to revise a fixed-fee quote. Fictional projects only.",
  robots: { index: false, follow: false },
};
export default function PilotLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
