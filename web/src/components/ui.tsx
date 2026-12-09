import type { ReactNode } from "react";
import { formatear, formatearPorc } from "@/lib/tipos";

export function Dato({
  etiqueta,
  valor,
  nota,
}: {
  etiqueta: string;
  valor: ReactNode;
  nota?: string;
}) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-3">
      <p className="text-[11px] font-medium uppercase tracking-wide text-slate-500">
        {etiqueta}
      </p>
      <p className="mt-1 text-lg font-semibold leading-tight text-slate-900 tabular-nums">
        {valor}
      </p>
      {nota ? <p className="mt-0.5 text-[11px] text-slate-500">{nota}</p> : null}
    </div>
  );
}

export function Barra({
  valor,
  color,
  altura = 6,
}: {
  valor: number;
  color: string;
  altura?: number;
}) {
  return (
    <div className="w-full overflow-hidden rounded-full bg-slate-100">
      <div
        className="rounded-full transition-[width] duration-500"
        style={{
          width: `${Math.max(0, Math.min(100, valor))}%`,
          backgroundColor: color,
          height: altura,
        }}
      />
    </div>
  );
}

export function Punto({ color }: { color: string }) {
  return (
    <span
      className="inline-block h-2.5 w-2.5 shrink-0 rounded-full ring-1 ring-black/5"
      style={{ backgroundColor: color }}
    />
  );
}

export function Cifra({ valor, sufijo }: { valor: number | null; sufijo?: string }) {
  if (valor === null || valor === undefined) return <>—</>;
  return (
    <>
      {formatear.format(valor)}
      {sufijo ? <span className="text-slate-500">{sufijo}</span> : null}
    </>
  );
}

export function Porcentaje({ valor }: { valor: number | null }) {
  if (valor === null || valor === undefined) return <>—</>;
  return <>{formatearPorc.format(valor)}%</>;
}
