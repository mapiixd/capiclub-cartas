import Link from "next/link";
export default function NotFound() {
  return (
    <main className="error-page">
      <span className="eyebrow muted">PÁGINA NO ENCONTRADA</span>
      <h1>Esta carta no estaba en la carpeta.</h1>
      <p>La página que buscas no existe o ya no está disponible.</p>
      <Link className="button button-primary" href="/">
        Volver al catálogo
      </Link>
    </main>
  );
}
