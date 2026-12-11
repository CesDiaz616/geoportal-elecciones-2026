"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { FeatureCollection, Geometry } from "geojson";
import Mapa, { type Metrica } from "@/components/Mapa";
import PanelResumen from "@/components/PanelResumen";
import PanelTerritorios from "@/components/PanelTerritorios";
import PanelOrganizaciones from "@/components/PanelOrganizaciones";
import PanelMasVotados from "@/components/PanelMasVotados";
import PanelImpugnaciones from "@/components/PanelImpugnaciones";
import ModalImpugnacion from "@/components/ModalImpugnacion";
import ModalUsuarios from "@/components/ModalUsuarios";
import Detalle from "@/components/Detalle";
import type {
  DetalleTerritorio,
  Dignidad,
  Organizacion,
  PropiedadesMapa,
  Resumen,
  TerritorioTop,
  UsuarioResumen,
  UsuarioSesion,
} from "@/lib/tipos";

type Tab = "resumen" | "territorios" | "organizaciones" | "votados" | "impugnaciones";

const TODAS_DIGNIDADES: { valor: Dignidad; texto: string }[] = [
  { valor: 18, texto: "Alcaldes" },
  { valor: 17, texto: "Prefectos" },
  { valor: 22, texto: "Juntas parroquiales" },
];

const METRICAS: { valor: Metrica; texto: string }[] = [
  { valor: "ganador", texto: "Ganador por organización" },
  { valor: "margen", texto: "Margen de victoria" },
  { valor: "participacion", texto: "Participación" },
];

export default function Geoportal({
  usuario,
  onUsuarioActualizado,
  onSalir,
}: {
  usuario: UsuarioSesion;
  onUsuarioActualizado: (usuario: UsuarioSesion) => void;
  onSalir: () => void;
}) {
  const dignidadesPermitidas = useMemo(
    () => TODAS_DIGNIDADES.filter((d) => usuario.dignidades.includes(d.valor)),
    [usuario.dignidades],
  );
  const [dignidad, setDignidad] = useState<Dignidad>(usuario.dignidades[0] ?? 18);
  const [metrica, setMetrica] = useState<Metrica>("ganador");
  const [topOrden, setTopOrden] = useState<"porcentaje" | "votos">("porcentaje");
  const [tab, setTab] = useState<Tab>("resumen");
  const [usuariosAbierto, setUsuariosAbierto] = useState(false);
  const [saliendo, setSaliendo] = useState(false);

  const [datos, setDatos] = useState<FeatureCollection<Geometry, PropiedadesMapa> | null>(null);
  const [resumen, setResumen] = useState<Resumen | null>(null);
  const [territorios, setTerritorios] = useState<TerritorioTop[]>([]);
  const [organizaciones, setOrganizaciones] = useState<Organizacion[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [seleccionado, setSeleccionado] = useState<string | null>(null);
  const [detalle, setDetalle] = useState<DetalleTerritorio | null>(null);
  const [detalleCargando, setDetalleCargando] = useState(false);
  const [detalleError, setDetalleError] = useState<string | null>(null);
  const [reintento, setReintento] = useState(0);
  const [impugnar, setImpugnar] = useState<string | null>(null);

  // Cambiar de dignidad reinicia la vista y dispara la carga.
  const cambiarDignidad = useCallback(
    (valor: Dignidad) => {
      if (valor === dignidad) return;
      setDignidad(valor);
      setCargando(true);
      setError(null);
      setSeleccionado(null);
      setDetalle(null);
      setDetalleError(null);
      setDetalleCargando(false);
      setImpugnar(null);
    },
    [dignidad],
  );

  const salir = useCallback(async () => {
    setSaliendo(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } finally {
      onSalir();
    }
  }, [onSalir]);

  const reintentar = useCallback(() => {
    setCargando(true);
    setError(null);
    setReintento((n) => n + 1);
  }, []);

  // Datos del tablero: mapa, totales, territorios y organizaciones.
  useEffect(() => {
    const ctrl = new AbortController();

    (async () => {
      try {
        const respuestas = await Promise.all([
          fetch(`/api/mapa?dignidad=${dignidad}`, { signal: ctrl.signal }),
          fetch(`/api/resumen?dignidad=${dignidad}`, { signal: ctrl.signal }),
          fetch(`/api/top?dignidad=${dignidad}&orden=votos&limite=500`, { signal: ctrl.signal }),
          fetch(`/api/organizaciones?dignidad=${dignidad}`, { signal: ctrl.signal }),
        ]);
        if (respuestas.some((r) => r.status === 401)) {
          onSalir();
          return;
        }
        if (respuestas.some((r) => r.status === 403)) {
          throw new Error("Sin permiso para consultar esta dignidad.");
        }
        if (respuestas.some((r) => !r.ok)) throw new Error("La API respondio con error");
        const [m, r, t, o] = await Promise.all(respuestas.map((x) => x.json()));
        if (ctrl.signal.aborted) return;
        setDatos(m);
        setResumen(r);
        setTerritorios(t);
        setOrganizaciones(o);
        setCargando(false);
      } catch (e) {
        if (ctrl.signal.aborted) return;
        console.error(e);
        setError(
          e instanceof Error && e.message.includes("permiso")
            ? e.message
            : "No se pudieron cargar los resultados. Revisa la conexion con la base.",
        );
        setCargando(false);
      }
    })();

    return () => ctrl.abort();
  }, [dignidad, reintento, onSalir]);

  // Detalle del territorio elegido.
  useEffect(() => {
    if (!seleccionado) return;
    const ctrl = new AbortController();

    fetch(`/api/territorio/${encodeURIComponent(seleccionado)}?dignidad=${dignidad}`, {
      signal: ctrl.signal,
    })
      .then((r) => {
        if (r.status === 401) {
          onSalir();
          throw new Error("sesion expirada");
        }
        if (!r.ok) throw new Error("sin detalle");
        return r.json();
      })
      .then((d) => {
        if (!ctrl.signal.aborted) setDetalle(d);
      })
      .catch((e) => {
        if (!ctrl.signal.aborted) {
          console.error(e);
          setDetalleError("No se pudo cargar el detalle del territorio.");
        }
      })
      .finally(() => {
        if (!ctrl.signal.aborted) setDetalleCargando(false);
      });

    return () => ctrl.abort();
  }, [seleccionado, dignidad, onSalir]);

  const seleccionar = useCallback((id: string) => {
    setSeleccionado(id);
    setDetalle(null);
    setDetalleError(null);
    setDetalleCargando(true);
  }, []);

  const permiteImpugnar = dignidad === 17 || dignidad === 18;

  // Al tocar el mapa se abre la ficha y, en prefectos/alcaldes, el formulario.
  const seleccionarDesdeMapa = useCallback(
    (id: string) => {
      seleccionar(id);
      if (permiteImpugnar) setImpugnar(id);
    },
    [seleccionar, permiteImpugnar],
  );

  const cerrarImpugnacion = useCallback(() => setImpugnar(null), []);

  const cerrarDetalle = useCallback(() => {
    setSeleccionado(null);
    setDetalle(null);
    setDetalleError(null);
    setDetalleCargando(false);
  }, []);

  useEffect(() => {
    const alEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !impugnar) cerrarDetalle();
    };
    window.addEventListener("keydown", alEscape);
    return () => window.removeEventListener("keydown", alEscape);
  }, [cerrarDetalle, impugnar]);

  const corte = useMemo(() => {
    const ultimo = resumen?.cortes?.[resumen.cortes.length - 1];
    return ultimo?.match(/\d{1,2}:\d{2}:\d{2}/)?.[0] ?? null;
  }, [resumen]);

  const etiquetaDignidad =
    dignidad === 17
      ? "Prefectos provinciales"
      : dignidad === 22
        ? "Juntas parroquiales"
        : "Alcaldes cantonales";

  return (
    <div className="flex h-dvh flex-col bg-slate-100 text-slate-900">
      <header className="z-20 shrink-0 border-b border-slate-200 bg-white px-4 py-3 lg:px-6">
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
          <div className="min-w-0">
            <p className="text-[10px] font-medium uppercase tracking-[0.14em] text-slate-500">
              Elecciones seccionales y CPCCS · Ecuador · 29 nov 2026
            </p>
            <h1 className="mt-0.5 text-lg font-semibold leading-tight text-slate-900 sm:text-xl">
              Resultados electorales {corte ? `· corte ${corte}` : ""}
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-sm">
              {dignidadesPermitidas.map((d) => (
                <button
                  key={d.valor}
                  type="button"
                  onClick={() => cambiarDignidad(d.valor)}
                  className={`rounded-md px-3 py-1.5 transition ${
                    dignidad === d.valor
                      ? "bg-slate-900 font-semibold text-white shadow-sm"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {d.texto}
                </button>
              ))}
            </div>

            <label className="flex items-center gap-1.5 text-xs text-slate-500">
              <span className="hidden sm:inline">Color del mapa:</span>
              <select
                value={metrica}
                onChange={(e) => setMetrica(e.target.value as Metrica)}
                className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs text-slate-700 outline-none focus:border-slate-400"
              >
                {METRICAS.map((m) => (
                  <option key={m.valor} value={m.valor}>
                    {m.texto}
                  </option>
                ))}
              </select>
            </label>

            <div className="flex items-center gap-1.5 border-l border-slate-200 pl-2 text-xs">
              <span className="hidden text-slate-600 md:inline" title={`@${usuario.usuario}`}>
                {usuario.nombre}
              </span>
              {usuario.rol === "admin" ? (
                <button
                  type="button"
                  onClick={() => setUsuariosAbierto(true)}
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-medium text-slate-700 transition hover:border-slate-300 hover:text-slate-900"
                >
                  Usuarios
                </button>
              ) : null}
              <button
                type="button"
                disabled={saliendo}
                onClick={salir}
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-medium text-slate-600 transition hover:border-slate-300 hover:text-slate-900 disabled:opacity-60"
              >
                {saliendo ? "Saliendo…" : "Salir"}
              </button>
            </div>
          </div>
        </div>
      </header>

      <main className="flex min-h-0 flex-1 flex-col overflow-hidden lg:flex-row">
        <section className="relative h-[48vh] shrink-0 lg:h-auto lg:min-h-0 lg:flex-1">
          <Mapa
            datos={datos}
            metrica={metrica}
            seleccionado={seleccionado}
            onSeleccionar={seleccionarDesdeMapa}
          />

          {cargando ? (
            <div className="absolute inset-0 z-[600] flex items-center justify-center bg-slate-100/70 backdrop-blur-sm">
              <div className="flex items-center gap-2 rounded-xl bg-white px-4 py-2 text-sm text-slate-600 shadow-md">
                <span className="h-3 w-3 animate-spin rounded-full border-2 border-slate-300 border-t-slate-700" />
                Cargando resultados…
              </div>
            </div>
          ) : null}

          {error ? (
            <div className="absolute inset-0 z-[600] flex items-center justify-center bg-slate-100/80 p-4 backdrop-blur-sm">
              <div className="max-w-sm rounded-xl border border-red-200 bg-white p-4 text-center shadow-md">
                <p className="text-sm text-slate-700">{error}</p>
                <button
                  type="button"
                  onClick={reintentar}
                  className="mt-3 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white"
                >
                  Reintentar
                </button>
              </div>
            </div>
          ) : null}

          <div className="pointer-events-none absolute bottom-3 right-3 z-[500] rounded-lg bg-white/90 px-2 py-1 text-[10px] text-slate-500 shadow-sm">
            {etiquetaDignidad}
          </div>
        </section>

        <aside className="flex min-h-0 flex-1 flex-col border-t border-slate-200 bg-white lg:w-[430px] lg:flex-none lg:border-l lg:border-t-0 xl:w-[470px]">
          {seleccionado ? (
            <Detalle
              detalle={detalle}
              cargando={detalleCargando}
              error={detalleError}
              onCerrar={cerrarDetalle}
              onImpugnar={
                seleccionado && permiteImpugnar ? () => setImpugnar(seleccionado) : undefined
              }
            />
          ) : (
            <>
              <nav
                className="flex shrink-0 overflow-x-auto border-b border-slate-200 bg-white px-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
                aria-label="Secciones"
              >
                {(
                  [
                    ["resumen", "Resumen"],
                    ["votados", "Más votados"],
                    ["territorios", "Territorios"],
                    ["organizaciones", "Organizaciones"],
                    ["impugnaciones", "Impugnaciones"],
                  ] as const
                ).map(([valor, texto]) => (
                  <button
                    key={valor}
                    type="button"
                    onClick={() => setTab(valor)}
                    className={`relative shrink-0 whitespace-nowrap px-3 py-2.5 text-[13px] transition ${
                      tab === valor
                        ? "font-semibold text-slate-900"
                        : "text-slate-500 hover:text-slate-800"
                    }`}
                  >
                    {texto}
                    {tab === valor ? (
                      <span className="absolute inset-x-2 bottom-0 h-0.5 rounded-full bg-slate-900" />
                    ) : null}
                  </button>
                ))}
              </nav>

              <div className="min-h-0 flex-1 overflow-hidden">
                {tab === "resumen" ? (
                  <div className="h-full overflow-y-auto">
                    <PanelResumen
                      resumen={resumen}
                      territorios={territorios}
                      organizaciones={organizaciones}
                      dignidad={dignidad}
                      conPoligono={datos?.features.length ?? 0}
                      topOrden={topOrden}
                      onTopOrden={setTopOrden}
                      onSeleccionar={seleccionar}
                    />
                  </div>
                ) : null}

                {tab === "votados" ? (
                  <PanelMasVotados
                    territorios={territorios}
                    dignidad={dignidad}
                    onSeleccionar={seleccionar}
                  />
                ) : null}

                {tab === "territorios" ? (
                  <PanelTerritorios
                    territorios={territorios}
                    dignidad={dignidad}
                    onSeleccionar={seleccionar}
                  />
                ) : null}

                {tab === "organizaciones" ? (
                  <PanelOrganizaciones organizaciones={organizaciones} dignidad={dignidad} />
                ) : null}

                {tab === "impugnaciones" ? (
                  permiteImpugnar ? (
                    <PanelImpugnaciones
                      key={dignidad}
                      dignidad={dignidad}
                      territorios={territorios}
                      onSeleccionar={seleccionar}
                    />
                  ) : (
                    <div className="p-4 text-sm text-slate-600">
                      Las impugnaciones en línea aplican únicamente a prefectos y alcaldes.
                    </div>
                  )
                ) : null}
              </div>

              <footer className="shrink-0 border-t border-slate-100 px-3 py-2 text-[10px] leading-relaxed text-slate-400">
                Fuente: CNE, resultados preliminares. Haz clic en un territorio para ver el
                detalle. El color identifica la organización ganadora.
              </footer>
            </>
          )}
        </aside>
      </main>

      <ModalImpugnacion
        abierto={impugnar !== null && permiteImpugnar}
        dignidad={dignidad}
        territorios={territorios}
        territorioId={impugnar}
        onCerrar={cerrarImpugnacion}
      />

      {usuario.rol === "admin" && usuariosAbierto ? (
        <ModalUsuarios
          usuarioActualId={usuario.id}
          onCerrar={() => setUsuariosAbierto(false)}
          onActualizado={(actualizado: UsuarioResumen) => {
            if (actualizado.id === usuario.id) {
              onUsuarioActualizado({
                id: actualizado.id,
                usuario: actualizado.usuario,
                nombre: actualizado.nombre,
                rol: actualizado.rol,
                dignidades: actualizado.dignidades,
              });
              if (!actualizado.dignidades.includes(dignidad)) {
                setDignidad(actualizado.dignidades[0] ?? 18);
              }
            }
          }}
        />
      ) : null}
    </div>
  );
}
