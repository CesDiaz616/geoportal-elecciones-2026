-- 002_funciones.sql
-- Funciones que consulta el sitio. Devuelven JSON listo para la API.
-- Idempotente: create or replace.

-- Nivel geografico propio de cada dignidad.
create or replace function elecciones.nivel_de(p_dignidad integer)
returns text
language sql immutable
as $$
  select case
    when p_dignidad = 17 then 'PROVINCIA'
    when p_dignidad = 22 then 'PARROQUIA'
    else 'CANTON'
  end;
$$;

-- GeoJSON de la capa que corresponde a la dignidad, ya unido a sus resultados.
create or replace function elecciones.mapa(p_dignidad integer)
returns jsonb
language sql stable
as $$
  with nivel as (
    select elecciones.nivel_de(p_dignidad) as n
  ),
  base as (
    select t.*, c.geom
    from elecciones.territorios t
    join elecciones.cantones c on c.id = t.id
    cross join nivel
    where t.cod_dignidad = p_dignidad
      and t.nivel = 'CANTON' and nivel.n = 'CANTON'
    union all
    select t.*, p.geom
    from elecciones.territorios t
    join elecciones.provincias p on p.id = t.id
    cross join nivel
    where t.cod_dignidad = p_dignidad
      and t.nivel = 'PROVINCIA' and nivel.n = 'PROVINCIA'
    union all
    select t.*, pa.geom
    from elecciones.territorios t
    join elecciones.parroquias pa on pa.id = t.id
    cross join nivel
    where t.cod_dignidad = p_dignidad
      and t.nivel = 'PARROQUIA' and nivel.n = 'PARROQUIA'
  )
  select jsonb_build_object(
    'type', 'FeatureCollection',
    'features', coalesce(jsonb_agg(jsonb_build_object(
      'type', 'Feature',
      'id', b.id,
      'properties', jsonb_build_object(
        'id', b.id,
        'territorio', b.territorio,
        'nivel', b.nivel,
        'provincia', b.provincia,
        'canton', b.canton,
        'dignidad', b.dignidad,
        'cod_dignidad', b.cod_dignidad,
        'candidato', b.candidato_1,
        'organizacion', b.organizacion_1,
        'votos', b.votos_1,
        'porc', b.porc_1,
        'candidato_2', b.candidato_2,
        'organizacion_2', b.organizacion_2,
        'votos_2', b.votos_2,
        'porc_2', b.porc_2,
        'margen', round(coalesce(b.porc_1, 0) - coalesce(b.porc_2, 0), 2),
        'n_opciones', b.n_opciones,
        'votos_validos', b.votos_validos,
        'nulos', b.nulos,
        'blancos', b.blancos,
        'sufragantes', b.sufragantes,
        'electores', b.electores,
        'participacion', b.participacion,
        'actas_validas', b.actas_validas,
        'actas_novedad', b.actas_novedad,
        'actas_pendientes', b.actas_pendientes,
        'corte_cne', b.corte_cne
      ),
      'geometry', ST_AsGeoJSON(ST_SimplifyPreserveTopology(b.geom, 0.001), 5)::jsonb
    )), '[]'::jsonb)
  )
  from base b;
$$;

-- Totales del territorio/dignidad para las tarjetas del tablero.
create or replace function elecciones.resumen(p_dignidad integer)
returns jsonb
language sql stable
as $$
  select jsonb_build_object(
    'dignidad', max(dignidad),
    'cod_dignidad', p_dignidad,
    'nivel', elecciones.nivel_de(p_dignidad),
    'n_territorios', count(*),
    'n_organizaciones', (select count(distinct organizacion)
                         from elecciones.resultados r
                         where r.cod_dignidad = p_dignidad
                           and r.nivel = elecciones.nivel_de(p_dignidad)),
    'votos_validos', coalesce(sum(votos_validos), 0),
    'nulos', coalesce(sum(nulos), 0),
    'blancos', coalesce(sum(blancos), 0),
    'sufragantes', coalesce(sum(sufragantes), 0),
    'electores', coalesce(sum(electores), 0),
    'participacion', round(100.0 * sum(sufragantes) / nullif(sum(electores), 0), 2),
    'actas_validas', coalesce(sum(actas_validas), 0),
    'actas_novedad', coalesce(sum(actas_novedad), 0),
    'actas_pendientes', coalesce(sum(actas_pendientes), 0),
    'cortes', (select jsonb_agg(distinct corte_cne)
               from elecciones.territorios t
               where t.cod_dignidad = p_dignidad
                 and t.nivel = elecciones.nivel_de(p_dignidad))
  )
  from elecciones.territorios
  where cod_dignidad = p_dignidad
    and nivel = elecciones.nivel_de(p_dignidad);
$$;

-- Ranking de territorios por votos o por porcentaje del ganador.
create or replace function elecciones.top(
  p_dignidad integer,
  p_orden text default 'porcentaje',
  p_limite integer default 10
)
returns jsonb
language sql stable
as $$
  select coalesce(jsonb_agg(to_jsonb(q) order by
    case when p_orden = 'votos' then q.votos end desc nulls last,
    case when p_orden = 'porcentaje' then q.porc end desc nulls last,
    q.votos desc
  ), '[]'::jsonb)
  from (
    select id, territorio, provincia, canton, nivel,
           candidato_1 as candidato, organizacion_1 as organizacion,
           votos_1 as votos, porc_1 as porc,
           candidato_2, organizacion_2, votos_2, porc_2,
           round(coalesce(porc_1, 0) - coalesce(porc_2, 0), 2) as margen,
           n_opciones, participacion, actas_pendientes, corte_cne
    from elecciones.territorios
    where cod_dignidad = p_dignidad
      and nivel = elecciones.nivel_de(p_dignidad)
    order by
      case when p_orden = 'votos' then votos_1 end desc nulls last,
      case when p_orden = 'porcentaje' then porc_1 end desc nulls last,
      votos_1 desc
    limit greatest(1, least(p_limite, 500))
  ) q;
$$;

-- Ranking de organizaciones: votos, victorias y peso.
create or replace function elecciones.organizaciones(p_dignidad integer)
returns jsonb
language sql stable
as $$
  with nivel as (
    select elecciones.nivel_de(p_dignidad) as n
  ),
  base as (
    select r.organizacion, r.votos, r.puesto, r.id
    from elecciones.resultados r, nivel
    where r.cod_dignidad = p_dignidad and r.nivel = nivel.n
  ),
  agg as (
    select organizacion,
           sum(votos)::bigint as votos,
           count(*) filter (where puesto = 1) as victorias,
           count(*) filter (where puesto = 2) as segundos,
           count(*) as postulaciones
    from base
    group by organizacion
  ),
  tot as (select sum(votos) as total from agg)
  select coalesce(jsonb_agg(to_jsonb(a) || jsonb_build_object(
           'peso', round(100.0 * a.votos / nullif(tot.total, 0), 2)
         ) order by a.victorias desc, a.votos desc), '[]'::jsonb)
  from agg a, tot;
$$;

-- Candidatos de un territorio, en orden de votos.
create or replace function elecciones.detalle(p_id text, p_dignidad integer)
returns jsonb
language sql stable
as $$
  select jsonb_build_object(
    'territorio', (select to_jsonb(t) from elecciones.territorios t
                    where t.id = p_id and t.cod_dignidad = p_dignidad),
    'candidatos', (
      select coalesce(jsonb_agg(jsonb_build_object(
               'puesto', r.puesto, 'candidato', r.candidato,
               'organizacion', r.organizacion, 'listas', r.listas,
               'votos', r.votos, 'porcentaje', r.porcentaje
             ) order by r.puesto), '[]'::jsonb)
      from elecciones.resultados r
      where r.id = p_id and r.cod_dignidad = p_dignidad
    )
  );
$$;

-- Huella para saber si cambio algo (la usa /api/estado).
create or replace function elecciones.huella()
returns text
language sql stable
as $$
  select count(*) || '|' || max(corte_cne)
  from elecciones.territorios;
$$;

-- El esquema es de solo lectura para el sitio; el cargador usa el rol postgres.
grant usage on schema elecciones to anon, authenticated;
grant select on all tables in schema elecciones to anon, authenticated;
grant execute on all functions in schema elecciones to anon, authenticated;
