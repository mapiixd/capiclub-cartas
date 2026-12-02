"use client";
import Link from "next/link";
import { RefreshCw } from "lucide-react";
export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <main className="error-page">
      <h1>No pudimos abrir esta página</h1>
      <p>
        Comprueba la conexión e intenta nuevamente. Si estás instalando el
        sistema, revisa la configuración de la base de datos.
      </p>
      <div className="heading-actions">
        <button className="button button-primary" onClick={reset}>
          <RefreshCw size={17} />
          Intentar de nuevo
        </button>
        <Link className="button button-outline" href="/">
          Ir al catálogo
        </Link>
      </div>
    </main>
  );
}
