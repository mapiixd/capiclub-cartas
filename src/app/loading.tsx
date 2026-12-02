import { LoaderCircle } from "lucide-react";
export default function Loading() {
  return (
    <main className="loading-page" role="status">
      <LoaderCircle className="spin" size={26} />
      <span>Abriendo la carpeta…</span>
    </main>
  );
}
