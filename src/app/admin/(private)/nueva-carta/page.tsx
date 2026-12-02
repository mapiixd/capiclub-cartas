import Link from "next/link";
import { AddCardForm } from "@/components/add-card-form";
import { requireAdminPage } from "@/server/auth";
export const metadata = { title: "Agregar cartas" };
export default async function AddCard() {
  await requireAdminPage();
  return (
    <>
      <Link className="back-link" href="/admin">
        Volver al inventario
      </Link>
      <div className="page-heading">
        <div>
          <span className="eyebrow muted">INGRESO DE STOCK</span>
          <h1>Una nueva pieza en la carpeta.</h1>
          <p>
            Busca la carta, elige su variante e ingresa las unidades
            disponibles.
          </p>
        </div>
      </div>
      <AddCardForm />
    </>
  );
}
