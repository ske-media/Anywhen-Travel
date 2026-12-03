import type { Metadata } from "next";
import { Showcase } from "./Showcase";

export const metadata: Metadata = { title: "Anywhen — Design system", robots: { index: false } };

export default function DevUiPage() {
  return <Showcase />;
}
