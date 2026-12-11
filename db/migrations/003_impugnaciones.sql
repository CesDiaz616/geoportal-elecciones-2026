-- 003_impugnaciones.sql
-- Registro de validaciones e impugnaciones para prefectos y alcaldes.
-- Solo se aceptan las dignidades 17 (prefecto) y 18 (alcalde).
-- Idempotente: se puede ejecutar mas de una vez.

create sequence if not exists elecciones.impugnaciones_folio_seq start 1;

create table if not exists elecciones.impugnaciones (
  id             bigint generated always as identity primary key,
  folio          text not null unique default (
                   'IMP-' || to_char(now(), 'YYYY') || '-' ||
                   lpad(nextval('elecciones.impugnaciones_folio_seq')::text, 5, '0')
                 ),
  cod_dignidad   smallint not null check (cod_dignidad in (17, 18)),
  dignidad       text not null,
  nivel          text not null check (nivel in ('PROVINCIA', 'CANTON')),
  territorio_id  text not null,
  territorio     text not null,
  provincia      text,
  canton         text,
  candidato      text,
  organizacion   text,
  tipo           text not null check (tipo in (
                   'impugnacion', 'revision_actas', 'recuento', 'nulidad', 'otra'
                 )),
  motivo         text not null check (char_length(motivo) between 20 and 2000),
  nombre         text not null check (char_length(nombre) between 3 and 120),
  contacto       text check (contacto is null or char_length(contacto) between 3 and 160),
  estado         text not null default 'recibida' check (estado in (
                   'recibida', 'en_revision', 'aceptada', 'rechazada'
                 )),
  respuesta      text check (respuesta is null or char_length(respuesta) between 1 and 2000),
  origen_hash    text,
  creado_en      timestamptz not null default now(),
  actualizado_en timestamptz not null default now()
);

create index if not exists impugnaciones_dignidad_fecha_idx
  on elecciones.impugnaciones (cod_dignidad, creado_en desc);
create index if not exists impugnaciones_estado_idx
  on elecciones.impugnaciones (estado);
create index if not exists impugnaciones_origen_idx
  on elecciones.impugnaciones (origen_hash, creado_en desc);

create or replace function elecciones.impugnaciones_actualizado()
returns trigger
language plpgsql
as $$
begin
  new.actualizado_en := now();
  return new;
end;
$$;

drop trigger if exists impugnaciones_actualizado on elecciones.impugnaciones;
create trigger impugnaciones_actualizado
before update on elecciones.impugnaciones
for each row execute function elecciones.impugnaciones_actualizado();

-- El sitio entra con la cadena de conexion (rol dueno). La API publica de
-- Supabase no debe poder leer nombres, contactos ni motivos.
alter table elecciones.impugnaciones enable row level security;
revoke all on elecciones.impugnaciones from anon, authenticated;
revoke all on sequence elecciones.impugnaciones_folio_seq from anon, authenticated;

comment on table elecciones.impugnaciones is
  'Validaciones e impugnaciones de resultados de prefectos y alcaldes.';
comment on column elecciones.impugnaciones.origen_hash is
  'Hash de la IP de origen para limitar envios; nunca se publica.';
comment on column elecciones.impugnaciones.contacto is
  'Dato de contacto del solicitante; no se devuelve en la API publica.';
