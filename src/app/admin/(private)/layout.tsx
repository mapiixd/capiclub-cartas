import type { Metadata } from "next";
import type { ReactNode } from "react";
import { AdminNav } from "@/components/admin-nav";
import { requireAdminPage } from "@/server/auth";
export const dynamic = "force-dynamic";
export const metadata: Metadata = { robots: { index: false, follow: false } };
export default async function AdminLayout({
  children,
}: {
  children: ReactNode;
}) {
  const admin = await requireAdminPage();
  return (
    <>
      <AdminNav name={admin.name} />
      <main className="admin-main">{children}</main>
    </>
  );
}
