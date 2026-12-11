-- 004_telegram.sql
-- Suscriptores de los avisos de Telegram.
-- El chat_id se guarda solo cuando la persona abre el enlace de invitacion
-- del equipo y pulsa Iniciar. Nunca se publica ni se devuelve por la API.
-- Idempotente: se puede ejecutar mas de una vez.

create table if not exists elecciones.telegram_suscripciones (
  chat_id        bigint primary key check (chat_id <> 0),
  nombre         text check (nombre is null or char_length(nombre) <= 120),
  usuario        text check (usuario is null or char_length(usuario) <= 64),
  activo         boolean not null default true,
  creado_en      timestamptz not null default now(),
  actualizado_en timestamptz not null default now()
);

create index if not exists telegram_suscripciones_activo_idx
  on elecciones.telegram_suscripciones (activo);

create or replace function elecciones.telegram_suscripciones_actualizado()
returns trigger
language plpgsql
as $$
begin
  new.actualizado_en := now();
  return new;
end;
$$;

drop trigger if exists telegram_suscripciones_actualizado
  on elecciones.telegram_suscripciones;
create trigger telegram_suscripciones_actualizado
before update on elecciones.telegram_suscripciones
for each row execute function elecciones.telegram_suscripciones_actualizado();

-- La API entra con la cadena de conexion. La clave publicable de Supabase no
-- debe poder leer ni escribir los chat_id.
alter table elecciones.telegram_suscripciones enable row level security;
revoke all on elecciones.telegram_suscripciones from anon, authenticated;

comment on table elecciones.telegram_suscripciones is
  'Chats de Telegram que reciben avisos de impugnaciones nuevas.';
comment on column elecciones.telegram_suscripciones.chat_id is
  'Identificador privado del chat; nunca se publica.';
