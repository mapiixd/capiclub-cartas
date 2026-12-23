import type { Metadata } from "next";
import type { ReactNode } from "react";
import { storeName } from "@/components/header";
import { catalogTitle } from "@/lib/catalog-games";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: `${storeName} · Singles ${catalogTitle}`,
    template: `%s · ${storeName}`,
  },
  description: `Explora las cartas individuales de ${catalogTitle} disponibles en la tienda, con precios y stock actualizado.`,
  robots: { index: true, follow: true },
};
export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="es">
      <body>
        {children}
        <footer className="site-footer">
          <span>
            © {new Date().getFullYear()} {storeName}
          </span>
          <span>Para jugar. Para coleccionar.</span>
        </footer>
      </body>
    </html>
  );
}
