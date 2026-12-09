-- 001_esquema.sql
-- Esquema base del geoportal de elecciones 2026.
-- Se puede ejecutar mas de una vez (idempotente).

create extension if not exists postgis with schema extensions;

create schema if not exists elecciones;

create table if not exists elecciones.schema_migraciones (
  nombre text primary key,
  aplicada_en timestamptz not null default now()
);

create table if not exists elecciones.provincias (
  id         text primary key,
  codpro     integer not null,
  provincia  text not null,
  geom       geometry(MultiPolygon, 4326) not null
);

create table if not exists elecciones.cantones (
  id         text primary key,
  codpro     integer not null,
  provincia  text not null,
  codcan     integer not null,
  canton     text not null,
  geom       geometry(MultiPolygon, 4326) not null
);

create table if not exists elecciones.parroquias (
  id         text primary key,
  codpro     integer not null,
  provincia  text not null,
  codcan     integer not null,
  canton     text not null,
  codpar     integer not null,
  parroquia  text not null,
  tipo       text,
  geom       geometry(MultiPolygon, 4326) not null
);

-- Una fila por candidato/lista en cada territorio y dignidad (formato largo).
create table if not exists elecciones.resultados (
  cod_dignidad  smallint not null,
  dignidad      text not null,
  nivel         text not null,
  id            text not null,
  territorio    text not null,
  puesto        smallint not null,
  candidato     text,
  organizacion  text,
  listas        text,
  votos         integer not null default 0,
  porcentaje    numeric(6,2),
  primary key (id, cod_dignidad, puesto)
);

-- Una fila por territorio y dignidad: resumen para pintar el mapa.
create table if not exists elecciones.territorios (
  cod_dignidad     smallint not null,
  dignidad         text not null,
  nivel            text not null,
  id               text not null,
  territorio       text not null,
  provincia        text,
  canton           text,
  candidato_1      text,
  organizacion_1   text,
  votos_1          integer,
  porc_1           numeric(6,2),
  candidato_2      text,
  organizacion_2   text,
  votos_2          integer,
  porc_2           numeric(6,2),
  n_opciones       smallint,
  votos_validos    integer,
  nulos            integer,
  blancos          integer,
  sufragantes      integer,
  electores        integer,
  participacion    numeric(6,2),
  actas_validas    integer,
  actas_novedad    integer,
  actas_pendientes integer,
  corte_cne        text,
  primary key (id, cod_dignidad)
);

create index if not exists resultados_dignidad_nivel_idx
  on elecciones.resultados (cod_dignidad, nivel);
create index if not exists resultados_organizacion_idx
  on elecciones.resultados (cod_dignidad, organizacion);
create index if not exists territorios_dignidad_nivel_idx
  on elecciones.territorios (cod_dignidad, nivel);
create index if not exists territorios_territorio_idx
  on elecciones.territorios (lower(territorio));

create index if not exists provincias_geom_idx on elecciones.provincias using gist (geom);
create index if not exists cantones_geom_idx on elecciones.cantones using gist (geom);
create index if not exists parroquias_geom_idx on elecciones.parroquias using gist (geom);

comment on table elecciones.resultados is
  'Resultados por candidato/lista. Fuente: CNE, corte 1-dic-2026.';
comment on table elecciones.territorios is
  'Resumen por territorio y dignidad (ganador, segundo y totales).';
