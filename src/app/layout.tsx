import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Header, storeName } from "@/components/header";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: `${storeName} · Singles Pokémon & One Piece`,
    template: `%s · ${storeName}`,
  },
  description:
    "Explora las cartas individuales disponibles en la tienda. Pokémon y One Piece, con precios y stock actualizado.",
  robots: { index: true, follow: true },
};
export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="es">
      <body>
        <Header />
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
