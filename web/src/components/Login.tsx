"use client";

import { useState, type FormEvent } from "react";
import type { UsuarioSesion } from "@/lib/tipos";

export default function Login({
  onAutenticado,
}: {
  onAutenticado: (usuario: UsuarioSesion) => void;
}) {
  const [usuario, setUsuario] = useState("");
  const [clave, setClave] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function manejarEnvio(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (enviando) return;

    setEnviando(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ usuario, clave }),
      });
      const datos = (await res.json().catch(() => null)) as {
        usuario?: UsuarioSesion;
        error?: string;
      } | null;

      if (!res.ok || !datos?.usuario) {
        setError(datos?.error ?? "No se pudo iniciar sesión.");
        setEnviando(false);
        return;
      }

      onAutenticado(datos.usuario);
    } catch {
      setError("Error de conexión. Intenta nuevamente.");
      setEnviando(false);
    }
  }

  return (
    <div className="flex min-h-dvh items-center justify-center bg-slate-100 px-4 py-10 text-slate-900">
      <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <p className="text-[10px] font-medium uppercase tracking-[0.14em] text-slate-500">
          Elecciones seccionales y CPCCS · Ecuador · 2026
        </p>
        <h1 className="mt-1 text-xl font-semibold text-slate-900">
          Acceso al geoportal
        </h1>
        <p className="mt-1 text-xs leading-relaxed text-slate-500">
          Inicia sesión para consultar los resultados de las dignidades autorizadas en tu cuenta.
        </p>

        <form onSubmit={manejarEnvio} className="mt-5 space-y-4">
          <div>
            <label
              htmlFor="campo-usuario"
              className="block text-xs font-medium text-slate-700"
            >
              Usuario
            </label>
            <input
              id="campo-usuario"
              type="text"
              autoComplete="username"
              required
              value={usuario}
              onChange={(e) => setUsuario(e.target.value)}
              placeholder="ej. prefectos"
              className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none placeholder:text-slate-400 focus:border-slate-400"
            />
          </div>

          <div>
            <label
              htmlFor="campo-clave"
              className="block text-xs font-medium text-slate-700"
            >
              Contraseña
            </label>
            <input
              id="campo-clave"
              type="password"
              autoComplete="current-password"
              required
              value={clave}
              onChange={(e) => setClave(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-slate-400"
            />
          </div>

          {error ? (
            <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {error}
            </p>
          ) : null}

          <button
            type="submit"
            disabled={enviando}
            className="w-full rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {enviando ? "Verificando…" : "Entrar"}
          </button>
        </form>
      </div>
    </div>
  );
}
