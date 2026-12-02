import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { currentAdmin, hasAdmin } from "@/server/auth";
import { LoginForm } from "@/components/login-form";
export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Administración",
  robots: { index: false, follow: false },
};
export default async function Login() {
  if (await currentAdmin()) redirect("/admin");
  return (
    <LoginForm
      setup={!(await hasAdmin())}
      tokenRequired={
        Boolean(process.env.SETUP_TOKEN) ||
        process.env.NODE_ENV === "production"
      }
    />
  );
}
