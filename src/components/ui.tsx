"use client";
import { useEffect, useId, useRef, type ReactNode } from "react";
import { X, ImageOff, LoaderCircle } from "lucide-react";

export function CardImage({
  src,
  name,
  className = "",
  fallbackSrc,
}: {
  src: string;
  name: string;
  className?: string;
  fallbackSrc?: string;
}) {
  const ref = useRef<HTMLImageElement>(null);
  const fallbackTried = useRef(false);
  useEffect(() => {
    if (ref.current) ref.current.style.display = "";
    fallbackTried.current = false;
  }, [src, fallbackSrc]);
  return (
    <div className={`card-image ${className}`}>
      <div className="image-fallback" aria-hidden="true">
        <ImageOff size={27} />
        <span>Sin imagen</span>
      </div>
      {src && (
        <img
          ref={ref}
          src={src}
          alt={name}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={(e) => {
            if (fallbackSrc && fallbackSrc !== src && !fallbackTried.current) {
              fallbackTried.current = true;
              e.currentTarget.src = fallbackSrc;
              return;
            }
            e.currentTarget.style.display = "none";
          }}
        />
      )}
    </div>
  );
}
export function Modal({
  title,
  children,
  onClose,
  wide = false,
}: {
  title: string;
  children: ReactNode;
  onClose: () => void;
  wide?: boolean;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const headingId = useId();
  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    const original = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      element?.close();
      document.body.style.overflow = original;
    };
  }, []);
  return (
    <dialog
      ref={dialog}
      aria-labelledby={headingId}
      className={`modal ${wide ? "modal-wide" : ""}`}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === dialog.current) onClose();
      }}
    >
      <div className="modal-header">
        <h2 id={headingId}>{title}</h2>
        <button
          type="button"
          className="icon-button"
          aria-label="Cerrar"
          onClick={onClose}
        >
          <X size={20} />
        </button>
      </div>
      {children}
    </dialog>
  );
}
export function Alert({
  children,
  success = false,
}: {
  children: ReactNode;
  success?: boolean;
}) {
  return (
    <div
      className={`alert ${success ? "alert-success" : ""}`}
      role={success ? "status" : "alert"}
    >
      {children}
    </div>
  );
}
export function Busy({ children = "Guardando…" }: { children?: ReactNode }) {
  return (
    <>
      <LoaderCircle size={17} className="spin" />
      {children}
    </>
  );
}
export async function adminRequest(
  action: string,
  body: Record<string, unknown> = {},
) {
  const response = await fetch("/api/admin", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action, ...body }),
  });
  const result = await response.json();
  if (!response.ok)
    throw new Error(result.error ?? "No se pudo completar la operación.");
  return result;
}
