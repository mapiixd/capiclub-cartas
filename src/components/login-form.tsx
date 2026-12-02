"use client";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { LockKeyhole, Layers3 } from "lucide-react";
import { Alert, Busy, adminRequest } from "./ui";
export function LoginForm({
  setup,
  tokenRequired,
}: {
  setup: boolean;
  tokenRequired: boolean;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const router = useRouter();
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const data = Object.fromEntries(new FormData(event.currentTarget));
    try {
      await adminRequest(setup ? "setup" : "login", data);
      router.push("/admin");
      router.refresh();
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }
  return (
    <main className="login-main">
      <div className="login-card">
        <span className="login-icon">
          {setup ? <Layers3 size={27} /> : <LockKeyhole size={27} />}
        </span>
        <span className="eyebrow muted">TU CARPETA, BAJO CONTROL</span>
        <h1>{setup ? "Prepara tu carpeta" : "Bienvenido de vuelta"}</h1>
        <p>
          {setup
            ? "Crea la cuenta de administrador para comenzar a ingresar cartas y registrar ventas."
            : "Ingresa para administrar tus cartas, stock y tickets."}
        </p>
        <form onSubmit={submit} className="form-stack">
          {error && <Alert>{error}</Alert>}
          {setup && (
            <label>
              Tu nombre
              <input
                name="name"
                required
                minLength={2}
                maxLength={100}
                autoComplete="name"
                placeholder="Nombre del administrador"
              />
            </label>
          )}
          <label>
            Correo electrónico
            <input
              name="email"
              type="email"
              required
              maxLength={200}
              autoComplete="username"
              placeholder="tu@tienda.cl"
            />
          </label>
          <label>
            Contraseña
            <input
              name="password"
              type="password"
              required
              minLength={setup ? 12 : 1}
              maxLength={200}
              autoComplete={setup ? "new-password" : "current-password"}
              placeholder={setup ? "Al menos 12 caracteres" : "Tu contraseña"}
            />
          </label>
          {setup && tokenRequired && (
            <label>
              Clave de instalación
              <input name="token" type="password" autoComplete="off" required />
              <span className="helper">
                Usa la clave configurada para instalar esta carpeta.
              </span>
            </label>
          )}
          <button className="button button-primary full-width" disabled={busy}>
            {busy ? (
              <Busy />
            ) : setup ? (
              "Crear administrador y comenzar"
            ) : (
              "Iniciar sesión"
            )}
          </button>
        </form>
        <Link href="/" className="text-button login-back">
          Volver al catálogo
        </Link>
      </div>
      <p className="login-foot">
        Acceso exclusivo para la administración de la tienda.
      </p>
    </main>
  );
}
