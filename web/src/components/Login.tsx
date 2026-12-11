"use client";

import { useState, type FormEvent } from "react";
import type { UsuarioSesion } from "@/lib/tipos";

type Modo = "login" | "registro";

export default function Login({
  onAutenticado,
}: {
  onAutenticado: (usuario: UsuarioSesion) => void;
}) {
  const [modo, setModo] = useState<Modo>("login");
  const [usuario, setUsuario] = useState("");
  const [nombre, setNombre] = useState("");
  const [clave, setClave] = useState("");
  const [confirmacion, setConfirmacion] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function cambiarModo(nuevo: Modo) {
    setModo(nuevo);
    setError(null);
    setClave("");
    setConfirmacion("");
  }

  async function manejarEnvio(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (enviando) return;

    if (modo === "registro") {
      if (clave.length < 8) {
        setError("La contraseña debe tener al menos 8 caracteres.");
        return;
      }
      if (clave !== confirmacion) {
        setError("Las contraseñas no coinciden.");
        return;
      }
    }

    setEnviando(true);
    setError(null);
    try {
      const ruta = modo === "registro" ? "/api/auth/registro" : "/api/auth/login";
      const cuerpo =
        modo === "registro" ? { usuario, nombre, clave } : { usuario, clave };

      const res = await fetch(ruta, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(cuerpo),
      });
      const datos = (await res.json().catch(() => null)) as {
        usuario?: UsuarioSesion;
        error?: string;
      } | null;

      if (!res.ok || !datos?.usuario) {
        setError(
          datos?.error ??
            (modo === "registro"
              ? "No se pudo crear la cuenta."
              : "No se pudo iniciar sesión."),
        );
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
          {modo === "registro" ? "Crear cuenta" : "Acceso al geoportal"}
        </h1>
        <p className="mt-1 text-xs leading-relaxed text-slate-500">
          {modo === "registro"
            ? "Regístrate para consultar los resultados de Alcaldes."
            : "Inicia sesión para consultar los resultados de las dignidades autorizadas en tu cuenta."}
        </p>

        <div className="mt-4 grid grid-cols-2 rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs">
          <button
            type="button"
            onClick={() => cambiarModo("login")}
            className={`rounded-md py-1.5 transition ${
              modo === "login"
                ? "bg-white font-semibold text-slate-900 shadow-sm"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            Iniciar sesión
          </button>
          <button
            type="button"
            onClick={() => cambiarModo("registro")}
            className={`rounded-md py-1.5 transition ${
              modo === "registro"
                ? "bg-white font-semibold text-slate-900 shadow-sm"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            Registrarse
          </button>
        </div>

        <form onSubmit={manejarEnvio} className="mt-4 space-y-3.5">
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
              placeholder={modo === "registro" ? "ej. maria.lopez" : "ej. prefectos"}
              className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none placeholder:text-slate-400 focus:border-slate-400"
            />
            {modo === "registro" ? (
              <p className="mt-1 text-[11px] text-slate-400">
                3 a 40 caracteres: minúsculas, números, punto, guion o guion bajo.
              </p>
            ) : null}
          </div>

          {modo === "registro" ? (
            <div>
              <label
                htmlFor="campo-nombre"
                className="block text-xs font-medium text-slate-700"
              >
                Nombre completo
              </label>
              <input
                id="campo-nombre"
                type="text"
                autoComplete="name"
                required
                minLength={2}
                maxLength={120}
                value={nombre}
                onChange={(e) => setNombre(e.target.value)}
                placeholder="ej. María López"
                className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none placeholder:text-slate-400 focus:border-slate-400"
              />
            </div>
          ) : null}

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
              autoComplete={modo === "registro" ? "new-password" : "current-password"}
              required
              minLength={modo === "registro" ? 8 : undefined}
              value={clave}
              onChange={(e) => setClave(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-slate-400"
            />
          </div>

          {modo === "registro" ? (
            <div>
              <label
                htmlFor="campo-confirmacion"
                className="block text-xs font-medium text-slate-700"
              >
                Confirmar contraseña
              </label>
              <input
                id="campo-confirmacion"
                type="password"
                autoComplete="new-password"
                required
                minLength={8}
                value={confirmacion}
                onChange={(e) => setConfirmacion(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-slate-400"
              />
            </div>
          ) : null}

          {modo === "registro" ? (
            <p className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] text-slate-600">
              Las cuentas nuevas tienen acceso únicamente a la dignidad de{" "}
              <strong className="font-semibold text-slate-800">Alcaldes</strong>.
            </p>
          ) : null}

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
            {enviando
              ? modo === "registro"
                ? "Creando cuenta…"
                : "Verificando…"
              : modo === "registro"
                ? "Crear cuenta"
                : "Entrar"}
          </button>
        </form>
      </div>
    </div>
  );
}
