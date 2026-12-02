import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Header } from "@/components/header";

export const metadata: Metadata = { robots: { index: false, follow: false } };

export default function AdminAreaLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <Header admin />
      {children}
    </>
  );
}
