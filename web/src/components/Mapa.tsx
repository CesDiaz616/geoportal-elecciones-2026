"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import type { FeatureCollection, Geometry } from "geojson";
import type * as Leaflet from "leaflet";
import { colorEscala, colorOrganizacion } from "@/lib/colores";
import type { PropiedadesMapa } from "@/lib/tipos";
import { formatear, formatearPorc } from "@/lib/tipos";

export type Metrica = "ganador" | "margen" | "participacion";

type Props = {
  datos: FeatureCollection<Geometry, PropiedadesMapa> | null;
  metrica: Metrica;
  seleccionado: string | null;
  onSeleccionar: (id: string) => void;
};

const LIMITES_ECUADOR: Leaflet.LatLngBoundsExpression = [
  [-5.2, -92.1],
  [1.8, -75.0],
];

const suscribirEscritorio = (alCambiar: () => void) => {
  const mq = window.matchMedia("(min-width: 1024px)");
  mq.addEventListener("change", alCambiar);
  return () => mq.removeEventListener("change", alCambiar);
};
const leerEscritorio = () => window.matchMedia("(min-width: 1024px)").matches;
const leerServidor = () => false;

function colorMetrica(
  p: PropiedadesMapa,
  metrica: Metrica,
  rango: { min: number; max: number },
): string {
  if (metrica === "ganador") return colorOrganizacion(p.organizacion);
  const valor = metrica === "margen" ? (p.margen ?? 0) : (p.participacion ?? 0);
  return colorEscala(valor, rango.min, rango.max);
}

export default function Mapa({ datos, metrica, seleccionado, onSeleccionar }: Props) {
  const contenedor = useRef<HTMLDivElement>(null);
  const mapaRef = useRef<Leaflet.Map | null>(null);
  const capaRef = useRef<Leaflet.GeoJSON | null>(null);
  const LRef = useRef<typeof import("leaflet") | null>(null);
  const claveVista = useRef("");
  const [listo, setListo] = useState(false);
  // La leyenda arranca abierta en escritorio y cerrada en celular; el clic
  // del usuario manda a partir de ahí.
  const pantallaAncha = useSyncExternalStore(
    suscribirEscritorio,
    leerEscritorio,
    leerServidor,
  );
  const [leyendaManual, setLeyendaManual] = useState<boolean | null>(null);
  const leyendaAbierta = leyendaManual ?? pantallaAncha;

  // Inicializa el mapa una sola vez (Leaflet necesita el navegador).
  useEffect(() => {
    let vivo = true;
    (async () => {
      const L = (await import("leaflet")).default;
      if (!vivo || !contenedor.current || mapaRef.current) return;

      const mapa = L.map(contenedor.current, {
        zoomControl: false,
        minZoom: 5,
        maxZoom: 13,
        maxBounds: [
          [-10, -100],
          [6, -68],
        ],
        maxBoundsViscosity: 0.6,
      });
      mapa.fitBounds(LIMITES_ECUADOR);

      L.tileLayer(
        "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}",
        {
          maxZoom: 16,
          attribution:
            'Tiles &copy; <a href="https://www.esri.com/">Esri</a> &mdash; Esri, DeLorme, NAVTEQ',
        },
      ).addTo(mapa);
      L.tileLayer(
        "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Reference/MapServer/tile/{z}/{y}/{x}",
        { maxZoom: 16, pane: "overlayPane" },
      ).addTo(mapa);

      L.control.zoom({ position: "bottomright" }).addTo(mapa);
      L.control.scale({ position: "bottomleft", imperial: false }).addTo(mapa);

      LRef.current = L;
      mapaRef.current = mapa;
      setListo(true);
    })();

    return () => {
      vivo = false;
      mapaRef.current?.remove();
      mapaRef.current = null;
      capaRef.current = null;
      LRef.current = null;
    };
  }, []);

  const rango = useMemo(() => {
    if (!datos) return { min: 0, max: 1 };
    const valores = datos.features.map((f) =>
      metrica === "margen" ? (f.properties.margen ?? 0) : (f.properties.participacion ?? 0),
    );
    return { min: Math.min(...valores), max: Math.max(...valores) };
  }, [datos, metrica]);

  // Dibuja o reemplaza la capa cuando cambian los datos o la metrica.
  useEffect(() => {
    const L = LRef.current;
    const mapa = mapaRef.current;
    if (!L || !mapa) return;

    if (!datos) {
      if (capaRef.current) {
        mapa.removeLayer(capaRef.current);
        capaRef.current = null;
      }
      return;
    }

    if (capaRef.current) {
      mapa.removeLayer(capaRef.current);
      capaRef.current = null;
    }

    const capa = L.geoJSON(datos, {
      style: (feature) => ({
        fillColor: colorMetrica(
          feature?.properties as PropiedadesMapa,
          metrica,
          rango,
        ),
        fillOpacity: 0.82,
        color: "#ffffff",
        weight: 0.7,
      }),
      onEachFeature: (feature, layer) => {
        const p = feature.properties as PropiedadesMapa;
        layer.on("click", () => onSeleccionar(p.id));
        layer.on("mouseover", () => {
          (layer as Leaflet.Path).setStyle({ weight: 2.2, color: "#0f172a" });
        });
        layer.on("mouseout", () => {
          (layer as Leaflet.Path).setStyle({ weight: 0.7, color: "#ffffff" });
        });
        layer.bindTooltip(tooltip(p), {
          sticky: true,
          direction: "top",
          opacity: 1,
          className: "tooltip-elecciones",
        });
      },
    }).addTo(mapa);

    capaRef.current = capa;
    const clave = `${datos.features.length}:${datos.features[0]?.id ?? ""}`;
    if (clave !== claveVista.current) {
      const b = capa.getBounds();
      if (b.isValid()) mapa.fitBounds(b, { padding: [12, 12] });
      claveVista.current = clave;
    }
    // onSeleccionar es estable; no se incluye para no redibujar.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [datos, metrica, rango, listo]);

  // Resalta el territorio elegido.
  useEffect(() => {
    const capa = capaRef.current;
    if (!capa) return;
    capa.eachLayer((layer) => {
      const id = (layer as unknown as { feature?: { properties: PropiedadesMapa } })
        .feature?.properties.id;
      (layer as Leaflet.Path).setStyle(
        id === seleccionado
          ? { weight: 2.6, color: "#0f172a" }
          : { weight: 0.7, color: "#ffffff" },
      );
    });
  }, [seleccionado]);

  const ganadores = useMemo(() => {
    if (!datos) return [];
    const conteo = new Map<string, number>();
    for (const f of datos.features) {
      const org = f.properties.organizacion ?? "Sin dato";
      conteo.set(org, (conteo.get(org) ?? 0) + 1);
    }
    return [...conteo.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8);
  }, [datos]);

  const ajustarVista = () => {
    const mapa = mapaRef.current;
    if (!mapa) return;
    const b = capaRef.current?.getBounds();
    mapa.fitBounds(b && b.isValid() ? b : LIMITES_ECUADOR, { padding: [12, 12] });
  };

  return (
    <div className="relative h-full w-full">
      <div ref={contenedor} className="absolute inset-0 z-0 bg-slate-200" />

      <button
        type="button"
        onClick={ajustarVista}
        className="absolute right-3 top-3 z-[500] rounded-lg border border-slate-200 bg-white/95 px-2.5 py-1.5 text-[11px] font-medium text-slate-600 shadow-sm backdrop-blur transition hover:bg-white hover:text-slate-900"
      >
        Ver todo Ecuador
      </button>

      <div className="absolute left-3 top-3 z-[500] flex max-w-[calc(100%-7.5rem)] flex-col items-start">
        <button
          type="button"
          onClick={() => setLeyendaManual(!leyendaAbierta)}
          className="rounded-lg border border-slate-200 bg-white/95 px-2.5 py-1 text-[11px] font-medium text-slate-600 shadow-sm backdrop-blur transition hover:text-slate-900"
          aria-expanded={leyendaAbierta}
        >
          Leyenda {leyendaAbierta ? "−" : "+"}
        </button>

        {leyendaAbierta ? (
          <div className="mt-1.5 max-h-[46vh] w-[15rem] max-w-full overflow-auto rounded-xl border border-slate-200/80 bg-white/95 p-3 text-xs shadow-md backdrop-blur">
            {metrica === "ganador" ? (
              <>
                <p className="mb-2 font-semibold text-slate-700">Organización ganadora</p>
                <ul className="space-y-1">
                  {ganadores.map(([org, n]) => (
                    <li key={org} className="flex items-start gap-1.5">
                      <span
                        className="mt-1 h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: colorOrganizacion(org) }}
                      />
                      <span className="text-slate-600">
                        <span className="line-clamp-2">{org}</span>
                        <span className="font-semibold text-slate-800"> · {n}</span>
                      </span>
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <>
                <p className="mb-2 font-semibold text-slate-700">
                  {metrica === "margen" ? "Margen de victoria (puntos)" : "Participación (%)"}
                </p>
                <div className="flex items-center gap-1">
                  {["#f0fdf4", "#bbf7d0", "#86efac", "#22c55e", "#15803d"].map((c) => (
                    <span key={c} className="h-3 flex-1 rounded-sm" style={{ backgroundColor: c }} />
                  ))}
                </div>
                <div className="mt-1 flex justify-between text-[11px] text-slate-500">
                  <span>{formatearPorc.format(rango.min)}</span>
                  <span>{formatearPorc.format(rango.max)}</span>
                </div>
              </>
            )}
          </div>
        ) : null}
      </div>
    </div>
  );
}

/** Tooltip construido con textContent: los nombres vienen de una fuente externa. */
function tooltip(p: PropiedadesMapa): HTMLElement {
  const el = document.createElement("div");
  el.className = "space-y-0.5 text-slate-800";

  const titulo = document.createElement("div");
  titulo.className = "text-sm font-semibold";
  titulo.textContent = p.territorio;
  el.appendChild(titulo);

  if (p.provincia && p.nivel === "CANTON") {
    const sub = document.createElement("div");
    sub.className = "text-[11px] text-slate-500";
    sub.textContent = p.provincia;
    el.appendChild(sub);
  }

  const linea = document.createElement("div");
  linea.className = "mt-1 flex items-center gap-1.5 text-xs";
  const punto = document.createElement("span");
  punto.className = "inline-block h-2 w-2 rounded-full";
  punto.style.backgroundColor = colorOrganizacion(p.organizacion);
  const texto = document.createElement("span");
  texto.textContent = `${p.candidato ?? "—"} · ${formatearPorc.format(p.porc ?? 0)}%`;
  linea.appendChild(punto);
  linea.appendChild(texto);
  el.appendChild(linea);

  const org = document.createElement("div");
  org.className = "text-[11px] text-slate-500";
  org.textContent = p.organizacion ?? "";
  el.appendChild(org);

  if (p.candidato_2) {
    const seg = document.createElement("div");
    seg.className = "mt-1 border-t border-slate-200 pt-1 text-[11px] text-slate-500";
    seg.textContent = `2.º: ${p.candidato_2} (${formatearPorc.format(p.porc_2 ?? 0)}%)`;
    el.appendChild(seg);
  }

  const pie = document.createElement("div");
  pie.className = "text-[11px] text-slate-400";
  pie.textContent = `${formatear.format(p.votos ?? 0)} votos · ${p.n_opciones ?? 0} opciones`;
  el.appendChild(pie);

  return el;
}
