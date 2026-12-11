-- 005_telegram_validacion.sql
-- Aviso de Telegram cuando cambia el estado o la respuesta de una impugnacion.
-- La base no guarda el token del bot: solo llama al sitio con pg_net y un
-- secreto interno guardado en Vault. El sitio envia el mensaje.
-- Idempotente: se puede ejecutar mas de una vez.

create extension if not exists pg_net;

create table if not exists elecciones.telegram_config (
  id             smallint primary key default 1 check (id = 1),
  sitio_url      text not null check (sitio_url ~ '^https://[^[:space:]]+$'),
  actualizado_en timestamptz not null default now()
);

insert into elecciones.telegram_config (id, sitio_url)
values (1, 'https://geoportal-elecciones-2026-nu.vercel.app')
on conflict (id) do nothing;

alter table elecciones.telegram_config enable row level security;
revoke all on elecciones.telegram_config from anon, authenticated;

create or replace function elecciones.avisar_cambio_impugnacion()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  sitio text;
  clave text;
  cuerpo jsonb;
begin
  if new.estado is not distinct from old.estado
     and new.respuesta is not distinct from old.respuesta then
    return new;
  end if;

  select c.sitio_url
    into sitio
    from elecciones.telegram_config c
   where c.id = 1;

  select s.decrypted_secret
    into clave
    from vault.decrypted_secrets s
   where s.name = 'telegram_avisos_secreto'
   limit 1;

  -- Sin sitio o sin clave todavia no se avisa; la validacion sigue su curso.
  if sitio is null or clave is null then
    return new;
  end if;

  cuerpo := jsonb_build_object(
    'folio', new.folio,
    'dignidad', new.dignidad,
    'nivel', new.nivel,
    'territorio', new.territorio,
    'provincia', new.provincia,
    'canton', new.canton,
    'candidato', new.candidato,
    'organizacion', new.organizacion,
    'tipo', new.tipo,
    'estado', new.estado,
    'respuesta', new.respuesta,
    'actualizado_en', new.actualizado_en
  );

  perform net.http_post(
    url := rtrim(sitio, '/') || '/api/telegram/validacion',
    body := cuerpo,
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-aviso-clave', clave
    ),
    timeout_milliseconds := 10000
  );

  return new;
exception
  when others then
    -- Un fallo del aviso nunca debe impedir la validacion.
    raise warning 'No se pudo avisar el cambio de %: %', new.folio, sqlerrm;
    return new;
end;
$$;

revoke all on function elecciones.avisar_cambio_impugnacion()
  from public, anon, authenticated;

drop trigger if exists impugnaciones_aviso_cambio on elecciones.impugnaciones;
create trigger impugnaciones_aviso_cambio
after update of estado, respuesta on elecciones.impugnaciones
for each row
when (old.estado is distinct from new.estado
      or old.respuesta is distinct from new.respuesta)
execute function elecciones.avisar_cambio_impugnacion();

comment on table elecciones.telegram_config is
  'Sitio que recibe los avisos de cambios de impugnaciones.';
comment on function elecciones.avisar_cambio_impugnacion() is
  'Llama al sitio para avisar por Telegram cuando se valida una impugnacion.';
