import type { ReactNode } from "react";
import { Header } from "@/components/header";
import { CartProvider } from "@/components/cart-provider";

export default function CatalogLayout({ children }: { children: ReactNode }) {
  return (
    <CartProvider>
      <Header />
      {children}
    </CartProvider>
  );
}
