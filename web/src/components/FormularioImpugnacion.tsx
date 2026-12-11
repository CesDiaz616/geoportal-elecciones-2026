"use client";

import { useEffect, useId, useMemo, useState, type FormEvent } from "react";
import type {
  Candidato,
  DetalleTerritorio,
  TerritorioTop,
  TipoImpugnacion,
} from "@/lib/tipos";

export const TIPOS: { valor: TipoImpugnacion; texto: string }[] = [
  { valor: "impugnacion", texto: "Impugnación" },
  { valor: "revision_actas", texto: "Revisión de actas" },
  { valor: "recuento", texto: "Solicitud de recuento" },
  { valor: "nulidad", texto: "Nulidad de votos" },
  { valor: "otra", texto: "Otra observación" },
];

const CAMPO =
  "mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none transition focus:border-slate-400 focus:ring-2 focus:ring-slate-200";

type Props = {
  dignidad: number;
  territorios: TerritorioTop[];
  territorioInicial?: string;
  onRegistrado?: (folio: string) => void;
  onCerrarExito?: () => void;
};

/**
 * Formulario compartido por la pestaña de impugnaciones y la ventana que se
 * abre al tocar una provincia o un cantón en el mapa.
 */
export default function FormularioImpugnacion({
  dignidad,
  territorios,
  territorioInicial,
  onRegistrado,
  onCerrarExito,
}: Props) {
  const baseId = useId();
  const idTerritorio = `${baseId}-territorio`;
  const idCandidato = `${baseId}-candidato`;
  const idTipo = `${baseId}-tipo`;
  const idMotivo = `${baseId}-motivo`;
  const idNombre = `${baseId}-nombre`;
  const idContacto = `${baseId}-contacto`;
  const idSitio = `${baseId}-sitio`;

  const [territorioId, setTerritorioId] = useState(territorioInicial ?? "");
  const [candidatos, setCandidatos] = useState<Candidato[]>([]);
  const [candidatoIdx, setCandidatoIdx] = useState("");
  const [tipo, setTipo] = useState<TipoImpugnacion>("impugnacion");
  const [motivo, setMotivo] = useState("");
  const [nombre, setNombre] = useState("");
  const [contacto, setContacto] = useState("");
  const [acepta, setAcepta] = useState(false);
  const [sitioWeb, setSitioWeb] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [errorForm, setErrorForm] = useState<string | null>(null);
  const [exito, setExito] = useState<{ folio: string } | null>(null);

  // Candidatos del territorio elegido, para poder precisar la observación.
  useEffect(() => {
    if (!territorioId) return;
    const ctrl = new AbortController();

    (async () => {
      try {
        const respuesta = await fetch(
          `/api/territorio/${encodeURIComponent(territorioId)}?dignidad=${dignidad}`,
          { signal: ctrl.signal },
        );
        if (!respuesta.ok) throw new Error("sin detalle");
        const datos: DetalleTerritorio = await respuesta.json();
        if (!ctrl.signal.aborted) setCandidatos(datos.candidatos ?? []);
      } catch {
        if (!ctrl.signal.aborted) setCandidatos([]);
      }
    })();

    return () => ctrl.abort();
  }, [territorioId, dignidad]);

  const opciones = useMemo(() => {
    const nivel = dignidad === 17 ? "PROVINCIA" : "CANTON";
    return [...territorios]
      .filter((t) => t.nivel === nivel)
      .sort((a, b) => a.territorio.localeCompare(b.territorio, "es"));
  }, [territorios, dignidad]);

  function cambiarTerritorio(id: string) {
    setTerritorioId(id);
    setCandidatoIdx("");
    setCandidatos([]);
    setErrorForm(null);
  }

  function limpiar() {
    setCandidatoIdx("");
    setTipo("impugnacion");
    setMotivo("");
    setNombre("");
    setContacto("");
    setAcepta(false);
    setSitioWeb("");
    setErrorForm(null);
  }

  async function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErrorForm(null);

    if (!territorioId) {
      setErrorForm("Selecciona la provincia o el cantón.");
      return;
    }
    if (motivo.trim().length < 20) {
      setErrorForm("El detalle debe tener al menos 20 caracteres.");
      return;
    }
    if (nombre.trim().length < 3) {
      setErrorForm("Escribe el nombre del responsable (mínimo 3 caracteres).");
      return;
    }
    if (!acepta) {
      setErrorForm("Debes aceptar la declaración para registrar la solicitud.");
      return;
    }

    const elegido = candidatoIdx === "" ? null : candidatos[Number(candidatoIdx)] ?? null;
    setEnviando(true);
    try {
      const respuesta = await fetch("/api/impugnaciones", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          dignidad,
          territorio_id: territorioId,
          tipo,
          motivo,
          nombre,
          contacto,
          acepta,
          candidato: elegido?.candidato ?? "",
          organizacion: elegido?.organizacion ?? "",
          sitio_web: sitioWeb,
        }),
      });
      const datos = await respuesta.json().catch(() => ({}));
      if (!respuesta.ok) {
        setErrorForm(
          typeof datos.error === "string"
            ? datos.error
            : "No se pudo registrar la solicitud.",
        );
        return;
      }

      const folio = String(datos.folio ?? "");
      limpiar();
      setExito({ folio });
      onRegistrado?.(folio);
    } catch {
      setErrorForm("No se pudo conectar con el servidor. Intenta de nuevo.");
    } finally {
      setEnviando(false);
    }
  }

  if (exito) {
    return (
      <div className="space-y-3 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-[13px] leading-relaxed text-emerald-900">
        <div>
          <p className="text-sm font-semibold">Solicitud registrada</p>
          <p className="mt-1">
            Guarda el folio{" "}
            <span className="font-mono font-semibold">{exito.folio}</span> para
            dar seguimiento. El detalle, el nombre y el contacto no se publican.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setExito(null)}
            className="rounded-lg border border-emerald-300 bg-white px-3 py-1.5 text-[12px] font-semibold text-emerald-800 transition hover:bg-emerald-100"
          >
            Registrar otra
          </button>
          {onCerrarExito ? (
            <button
              type="button"
              onClick={onCerrarExito}
              className="rounded-lg bg-emerald-800 px-3 py-1.5 text-[12px] font-semibold text-white transition hover:bg-emerald-900"
            >
              Cerrar
            </button>
          ) : null}
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={enviar} className="space-y-3">
      <div>
        <label htmlFor={idTerritorio} className="text-[11px] font-medium text-slate-600">
          {dignidad === 17 ? "Provincia" : "Cantón"}
        </label>
        <select
          id={idTerritorio}
          value={territorioId}
          onChange={(e) => cambiarTerritorio(e.target.value)}
          className={CAMPO}
          required
        >
          <option value="">Selecciona…</option>
          {opciones.map((t) => (
            <option key={t.id} value={t.id}>
              {t.nivel === "CANTON" && t.provincia
                ? `${t.territorio} · ${t.provincia}`
                : t.territorio}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label htmlFor={idCandidato} className="text-[11px] font-medium text-slate-600">
          Candidato u organización (opcional)
        </label>
        <select
          id={idCandidato}
          value={candidatoIdx}
          onChange={(e) => setCandidatoIdx(e.target.value)}
          className={CAMPO}
          disabled={!territorioId || candidatos.length === 0}
        >
          <option value="">
            {territorioId
              ? candidatos.length
                ? "No especificar"
                : "Sin candidatos disponibles"
              : "Elige primero el territorio"}
          </option>
          {candidatos.map((c, i) => (
            <option key={`${c.puesto}-${c.candidato ?? i}`} value={String(i)}>
              {[c.candidato, c.organizacion].filter(Boolean).join(" · ") ||
                `Opción ${c.puesto}`}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label htmlFor={idTipo} className="text-[11px] font-medium text-slate-600">
          Tipo de solicitud
        </label>
        <select
          id={idTipo}
          value={tipo}
          onChange={(e) => setTipo(e.target.value as TipoImpugnacion)}
          className={CAMPO}
        >
          {TIPOS.map((t) => (
            <option key={t.valor} value={t.valor}>
              {t.texto}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label htmlFor={idMotivo} className="text-[11px] font-medium text-slate-600">
          Detalle de la observación
        </label>
        <textarea
          id={idMotivo}
          value={motivo}
          onChange={(e) => setMotivo(e.target.value)}
          className={`${CAMPO} min-h-24 resize-y`}
          maxLength={2000}
          minLength={20}
          rows={4}
          placeholder="Describe el hecho, el acta o el dato que se debe revisar."
          required
        />
        <p className="mt-1 text-[10px] text-slate-400">
          Mínimo 20 caracteres. No incluyas datos personales de terceros.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor={idNombre} className="text-[11px] font-medium text-slate-600">
            Nombre del responsable
          </label>
          <input
            id={idNombre}
            value={nombre}
            onChange={(e) => setNombre(e.target.value)}
            className={CAMPO}
            maxLength={120}
            minLength={3}
            autoComplete="name"
            required
          />
        </div>
        <div>
          <label htmlFor={idContacto} className="text-[11px] font-medium text-slate-600">
            Contacto (opcional)
          </label>
          <input
            id={idContacto}
            value={contacto}
            onChange={(e) => setContacto(e.target.value)}
            className={CAMPO}
            maxLength={160}
            autoComplete="email"
            placeholder="Correo o teléfono"
          />
        </div>
      </div>

      <div className="hidden" aria-hidden="true">
        <label htmlFor={idSitio}>Sitio web</label>
        <input
          id={idSitio}
          tabIndex={-1}
          autoComplete="off"
          value={sitioWeb}
          onChange={(e) => setSitioWeb(e.target.value)}
        />
      </div>

      <label className="flex items-start gap-2 text-[11px] leading-relaxed text-slate-600">
        <input
          type="checkbox"
          checked={acepta}
          onChange={(e) => setAcepta(e.target.checked)}
          className="mt-0.5 h-4 w-4 shrink-0 rounded border-slate-300"
        />
        <span>
          Declaro que la información es veraz y acepto que el equipo la revise.
          Mi nombre y mi contacto no se publican.
        </span>
      </label>

      {errorForm ? (
        <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-[12px] text-rose-800">
          {errorForm}
        </p>
      ) : null}

      <button
        type="submit"
        disabled={enviando}
        className="w-full rounded-lg bg-slate-900 px-3 py-2 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {enviando ? "Registrando…" : "Registrar solicitud"}
      </button>

      <p className="text-[10px] leading-relaxed text-slate-400">
        Este registro es informativo y no sustituye una impugnación formal ante
        el CNE.
      </p>
    </form>
  );
}
