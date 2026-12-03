import Link from "next/link";
import Image from "next/image";
import { LayoutGrid, LockKeyhole } from "lucide-react";
import { CartLink } from "./cart-provider";
export const storeName =
  process.env.NEXT_PUBLIC_STORE_NAME || "CapiClub Cartas";
export function Header({ admin = false }: { admin?: boolean }) {
  return (
    <header className="site-header">
      <div className="header-inner">
        <Link className="brand" href="/" aria-label={`${storeName}, inicio`}>
          <span className="brand-icon">
            <Image
              className="brand-logo"
              src="/brand/capiclub-logo.webp"
              alt=""
              width={56}
              height={56}
              sizes="(max-width: 760px) 44px, 56px"
              preload
            />
          </span>
          <span>
            {storeName}
            <small>{admin ? "ADMINISTRACIÓN" : "CARPETA DE SINGLES"}</small>
          </span>
        </Link>
        <nav aria-label="Navegación principal">
          <Link href="/" className="header-catalog">
            <LayoutGrid size={17} />
            Catálogo
          </Link>
          {admin && (
            <Link
              className="admin-link"
              href="/admin"
              aria-label="Administración"
            >
              <LockKeyhole size={16} />
              <span>Administración</span>
            </Link>
          )}
          {!admin && <CartLink />}
        </nav>
      </div>
    </header>
  );
}
