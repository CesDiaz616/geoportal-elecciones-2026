-- 006_usuarios.sql
-- Cuentas de usuario, permisos por dignidad, sesiones e intentos de acceso.
-- Las claves se guardan solo como hash scrypt y los tokens de sesion como
-- hash SHA-256. Ninguna tabla es accesible desde anon o authenticated.
-- Idempotente: se puede ejecutar mas de una vez.

create table if not exists elecciones.usuarios (
  id             uuid primary key default gen_random_uuid(),
  usuario        text not null unique
                   check (usuario ~ '^[a-z0-9_.-]{3,40}$'),
  nombre         text not null
                   check (char_length(nombre) between 2 and 120),
  rol            text not null default 'consulta'
                   check (rol in ('admin', 'consulta')),
  dignidades     smallint[] not null
                   check (
                     cardinality(dignidades) >= 1
                     and dignidades <@ array[17, 18, 22]::smallint[]
                   ),
  clave_hash     text not null,
  activo         boolean not null default true,
  creado_en      timestamptz not null default now(),
  actualizado_en timestamptz not null default now()
);

create table if not exists elecciones.sesiones (
  token_hash text primary key,
  usuario_id uuid not null references elecciones.usuarios(id) on delete cascade,
  creado_en  timestamptz not null default now(),
  expira_en  timestamptz not null
);

create index if not exists sesiones_usuario_idx
  on elecciones.sesiones (usuario_id);
create index if not exists sesiones_expira_idx
  on elecciones.sesiones (expira_en);

create table if not exists elecciones.login_intentos (
  clave           text primary key,
  intentos        integer not null default 0,
  bloqueado_hasta timestamptz,
  actualizado_en  timestamptz not null default now()
);

create or replace function elecciones.usuarios_actualizado()
returns trigger
language plpgsql
as $$
begin
  new.actualizado_en := now();
  return new;
end;
$$;

drop trigger if exists usuarios_actualizado on elecciones.usuarios;
create trigger usuarios_actualizado
before update on elecciones.usuarios
for each row execute function elecciones.usuarios_actualizado();

-- Solo el servidor (via DATABASE_URL) lee y escribe estas tablas.
alter table elecciones.usuarios enable row level security;
alter table elecciones.sesiones enable row level security;
alter table elecciones.login_intentos enable row level security;

revoke all on elecciones.usuarios from anon, authenticated;
revoke all on elecciones.sesiones from anon, authenticated;
revoke all on elecciones.login_intentos from anon, authenticated;

comment on table elecciones.usuarios is
  'Cuentas con permisos de lectura por codigo de dignidad (17, 18, 22).';
comment on table elecciones.sesiones is
  'Sesiones activas almacenadas unicamente como hash SHA-256 del token.';
