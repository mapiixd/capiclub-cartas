import Link from "next/link";
import { Layers3, LayoutGrid, LockKeyhole } from "lucide-react";
export const storeName =
  process.env.NEXT_PUBLIC_STORE_NAME || "CapiClub Cartas";
export function Header() {
  return (
    <header className="site-header">
      <div className="header-inner">
        <Link className="brand" href="/" aria-label={`${storeName}, inicio`}>
          <span className="brand-icon">
            <Layers3 size={23} />
          </span>
          <span>
            {storeName}
            <small>CARPETA DE SINGLES</small>
          </span>
        </Link>
        <nav aria-label="Navegación principal">
          <Link href="/" className="header-catalog">
            <LayoutGrid size={17} />
            Catálogo
          </Link>
          <Link
            className="admin-link"
            href="/admin"
            aria-label="Administración"
          >
            <LockKeyhole size={16} />
            <span>Administración</span>
          </Link>
        </nav>
      </div>
    </header>
  );
}
