"use client";

import { useEffect, useState } from "react";
import { DIGNIDADES, type Dignidad, type UsuarioResumen } from "@/lib/tipos";

const OPCIONES: Dignidad[] = [18, 17, 22];

export default function ModalUsuarios({
  usuarioActualId,
  onCerrar,
  onActualizado,
}: {
  usuarioActualId: string;
  onCerrar: () => void;
  onActualizado: (usuario: UsuarioResumen) => void;
}) {
  const [usuarios, setUsuarios] = useState<UsuarioResumen[]>([]);
  const [cargando, setCargando] = useState(true);
  const [guardandoId, setGuardandoId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelado = false;

    fetch("/api/usuarios")
      .then(async (r) => {
        const datos = (await r.json().catch(() => null)) as {
          usuarios?: UsuarioResumen[];
          error?: string;
        } | null;
        if (!r.ok || !datos?.usuarios) {
          throw new Error(datos?.error ?? "No se pudieron cargar los usuarios");
        }
        if (!cancelado) setUsuarios(datos.usuarios);
      })
      .catch((e: unknown) => {
        if (!cancelado) {
          setError(e instanceof Error ? e.message : "Error al consultar usuarios");
        }
      })
      .finally(() => {
        if (!cancelado) setCargando(false);
      });

    return () => {
      cancelado = true;
    };
  }, []);

  async function guardar(u: UsuarioResumen, dignidades: Dignidad[], activo: boolean) {
    if (dignidades.length === 0) {
      setError("Cada usuario debe conservar al menos una dignidad.");
      return;
    }
    setGuardandoId(u.id);
    setError(null);
    try {
      const res = await fetch("/api/usuarios", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: u.id, dignidades, activo }),
      });
      const datos = (await res.json().catch(() => null)) as {
        usuario?: UsuarioResumen;
        error?: string;
      } | null;
      if (!res.ok || !datos?.usuario) {
        setError(datos?.error ?? "No se pudo actualizar el usuario.");
        return;
      }
      setUsuarios((prev) =>
        prev.map((item) => (item.id === u.id ? datos.usuario! : item)),
      );
      onActualizado(datos.usuario);
    } catch {
      setError("Error de conexión al guardar.");
    } finally {
      setGuardandoId(null);
    }
  }

  function alternarDignidad(u: UsuarioResumen, d: Dignidad) {
    const tiene = u.dignidades.includes(d);
    const nuevas = tiene
      ? u.dignidades.filter((item) => item !== d)
      : [...u.dignidades, d];
    if (nuevas.length === 0) {
      setError("Cada usuario debe conservar al menos una dignidad.");
      return;
    }
    void guardar(u, nuevas, u.activo);
  }

  return (
    <div
      className="fixed inset-0 z-[1000] flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-[2px]"
      onClick={onCerrar}
    >
      <div
        className="flex max-h-[88dvh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Usuarios y permisos por dignidad
            </h2>
            <p className="text-xs text-slate-500">
              Activa o desactiva las dignidades que cada cuenta puede consultar.
            </p>
          </div>
          <button
            type="button"
            onClick={onCerrar}
            className="rounded-lg px-2.5 py-1 text-xs font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-900"
          >
            Cerrar
          </button>
        </div>

        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-5">
          {error ? (
            <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {error}
            </p>
          ) : null}

          {cargando ? (
            <p className="text-sm text-slate-500">Cargando usuarios…</p>
          ) : (
            usuarios.map((u) => {
              const esActual = u.id === usuarioActualId;
              const ocupado = guardandoId === u.id;
              return (
                <div
                  key={u.id}
                  className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold text-slate-900">
                          {u.nombre}
                        </span>
                        <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[10px] font-medium text-slate-700">
                          {u.usuario}
                        </span>
                        <span className="rounded-full border border-slate-200 bg-white px-2 py-0.5 text-[10px] text-slate-600">
                          {u.rol === "admin" ? "Admin" : "Consulta"}
                        </span>
                      </div>
                    </div>

                    <label className="flex items-center gap-1.5 text-xs text-slate-600">
                      <input
                        type="checkbox"
                        checked={u.activo}
                        disabled={esActual || ocupado}
                        onChange={(e) => guardar(u, u.dignidades, e.target.checked)}
                        className="rounded border-slate-300"
                      />
                      Activo
                    </label>
                  </div>

                  <div className="mt-3 flex flex-wrap gap-2">
                    {OPCIONES.map((d) => {
                      const marcado = u.dignidades.includes(d);
                      return (
                        <button
                          key={d}
                          type="button"
                          disabled={ocupado}
                          onClick={() => alternarDignidad(u, d)}
                          className={`rounded-lg border px-2.5 py-1 text-xs transition ${
                            marcado
                              ? "border-slate-900 bg-slate-900 font-medium text-white"
                              : "border-slate-200 bg-white text-slate-600 hover:border-slate-300"
                          } disabled:opacity-60`}
                        >
                          {DIGNIDADES[d].nombre} ({d})
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
