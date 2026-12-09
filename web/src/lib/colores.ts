/**
 * Colores estables por organizacion politica.
 * No hay colores oficiales en la fuente: se deriva un tono estable del nombre.
 * Un partido conserva el mismo color en el mapa, la leyenda y las tablas.
 */
const PALETA = [
  "#2563eb", "#dc2626", "#059669", "#d97706", "#7c3aed",
  "#0891b2", "#be185d", "#4d7c0f", "#c2410c", "#4338ca",
  "#0f766e", "#b91c1c", "#a21caf", "#15803d", "#b45309",
  "#1d4ed8", "#9f1239", "#365314", "#6d28d9", "#0e7490",
  "#92400e", "#831843", "#14532d", "#312e81", "#7f1d1d",
];

function hash(texto: string): number {
  let h = 2166136261;
  for (let i = 0; i < texto.length; i++) {
    h ^= texto.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function colorOrganizacion(nombre: string | null | undefined): string {
  if (!nombre) return "#94a3b8";
  const h = hash(nombre);
  // 25 colores curados + tono derivado para el resto.
  if (h % 3 !== 0) return PALETA[h % PALETA.length];
  const tono = h % 360;
  return `hsl(${tono} 58% 42%)`;
}

/** Escala secuencial para margen y participacion (5 tramos). */
export function colorEscala(valor: number, min: number, max: number): string {
  const rango = max - min || 1;
  const t = Math.min(1, Math.max(0, (valor - min) / rango));
  if (t < 0.2) return "#f0fdf4";
  if (t < 0.4) return "#bbf7d0";
  if (t < 0.6) return "#86efac";
  if (t < 0.8) return "#22c55e";
  return "#15803d";
}

export const ESCALA_TRAMOS = [
  { etiqueta: "Bajo", color: "#f0fdf4" },
  { etiqueta: "", color: "#bbf7d0" },
  { etiqueta: "", color: "#86efac" },
  { etiqueta: "", color: "#22c55e" },
  { etiqueta: "Alto", color: "#15803d" },
];
