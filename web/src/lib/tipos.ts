export type Dignidad = 17 | 18 | 22;

export type RolUsuario = "admin" | "consulta";

export type UsuarioSesion = {
  id: string;
  usuario: string;
  nombre: string;
  rol: RolUsuario;
  dignidades: Dignidad[];
};

export type UsuarioResumen = UsuarioSesion & {
  activo: boolean;
  creado_en: string;
};

export type Resumen = {
  dignidad: string;
  cod_dignidad: number;
  nivel: string;
  n_territorios: number;
  n_organizaciones: number;
  votos_validos: number;
  nulos: number;
  blancos: number;
  sufragantes: number;
  electores: number;
  participacion: number | null;
  actas_validas: number;
  actas_novedad: number;
  actas_pendientes: number;
  cortes: string[] | null;
};

export type TerritorioTop = {
  id: string;
  territorio: string;
  provincia: string | null;
  canton: string | null;
  nivel: string;
  candidato: string | null;
  organizacion: string | null;
  votos: number | null;
  porc: number | null;
  candidato_2: string | null;
  organizacion_2: string | null;
  votos_2: number | null;
  porc_2: number | null;
  margen: number | null;
  n_opciones: number | null;
  participacion: number | null;
  actas_pendientes: number | null;
  corte_cne: string | null;
};

export type Organizacion = {
  organizacion: string;
  votos: number;
  victorias: number;
  segundos: number;
  postulaciones: number;
  peso: number;
};

export type Candidato = {
  puesto: number;
  candidato: string | null;
  organizacion: string | null;
  listas: string | null;
  votos: number;
  porcentaje: number | null;
};

export type DetalleTerritorio = {
  territorio: TerritorioTop & {
    votos_validos: number | null;
    nulos: number | null;
    blancos: number | null;
    sufragantes: number | null;
    electores: number | null;
    actas_validas: number | null;
    actas_novedad: number | null;
  };
  candidatos: Candidato[];
};

export type PropiedadesMapa = {
  id: string;
  territorio: string;
  nivel: string;
  provincia: string | null;
  canton: string | null;
  dignidad: string;
  cod_dignidad: number;
  candidato: string | null;
  organizacion: string | null;
  votos: number | null;
  porc: number | null;
  candidato_2: string | null;
  organizacion_2: string | null;
  votos_2: number | null;
  porc_2: number | null;
  margen: number | null;
  n_opciones: number | null;
  votos_validos: number | null;
  nulos: number | null;
  blancos: number | null;
  sufragantes: number | null;
  electores: number | null;
  participacion: number | null;
  actas_validas: number | null;
  actas_novedad: number | null;
  actas_pendientes: number | null;
  corte_cne: string | null;
};

export type EstadoImpugnacion = "recibida" | "en_revision" | "aceptada" | "rechazada";

export type TipoImpugnacion =
  | "impugnacion"
  | "revision_actas"
  | "recuento"
  | "nulidad"
  | "otra";

export type Impugnacion = {
  folio: string;
  cod_dignidad: number;
  dignidad: string;
  nivel: string;
  territorio_id: string;
  territorio: string;
  provincia: string | null;
  canton: string | null;
  candidato: string | null;
  organizacion: string | null;
  tipo: TipoImpugnacion;
  estado: EstadoImpugnacion;
  respuesta: string | null;
  creado_en: string;
  actualizado_en: string;
};

export type ResumenImpugnaciones = {
  total: number;
  en_tramite: number;
  resueltas: number;
};

export type RespuestaImpugnaciones = {
  resumen: ResumenImpugnaciones;
  items: Impugnacion[];
};

export const DIGNIDADES: Record<Dignidad, { nombre: string; nivel: string; unidad: string }> = {
  18: { nombre: "Alcaldes", nivel: "CANTON", unidad: "cantones" },
  17: { nombre: "Prefectos", nivel: "PROVINCIA", unidad: "provincias" },
  22: { nombre: "Juntas parroquiales", nivel: "PARROQUIA", unidad: "parroquias" },
};

export const formatear = new Intl.NumberFormat("es-EC");
export const formatearPorc = new Intl.NumberFormat("es-EC", {
  minimumFractionDigits: 1,
  maximumFractionDigits: 2,
});
