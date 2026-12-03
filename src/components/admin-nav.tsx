"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import {
  Layers3,
  ReceiptText,
  History,
  LogOut,
  ShoppingBag,
} from "lucide-react";
import { adminRequest } from "./ui";
export function AdminNav({ name }: { name: string }) {
  const pathname = usePathname();
  const router = useRouter();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <div className="admin-nav-wrap">
      <div className="admin-nav">
        <nav aria-label="Administración">
          {[
            { href: "/admin", label: "Inventario", Icon: Layers3 },
            { href: "/admin/reservas", label: "Reservas", Icon: ShoppingBag },
            { href: "/admin/tickets", label: "Tickets", Icon: ReceiptText },
            { href: "/admin/movimientos", label: "Movimientos", Icon: History },
          ].map(({ href, label, Icon }) => {
            const active =
              href === "/admin"
                ? pathname === href || pathname === "/admin/nueva-carta"
                : pathname.startsWith(href);
            return (
              <Link
                key={href}
                href={href}
                aria-current={active ? "page" : undefined}
                className={active ? "active" : ""}
              >
                <Icon size={17} />
                {label}
              </Link>
            );
          })}
        </nav>
        <div className="admin-identity">
          <span>{name}</span>
          <button
            className="icon-button"
            disabled={busy}
            title="Cerrar sesión"
            aria-label="Cerrar sesión"
            onClick={async () => {
              setBusy(true);
              try {
                await adminRequest("logout");
                router.push("/admin/login");
                router.refresh();
              } catch {
                setError("No se pudo cerrar sesión.");
                setBusy(false);
              }
            }}
          >
            <LogOut size={17} />
          </button>
        </div>
      </div>
      {error && (
        <p className="error-text" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
