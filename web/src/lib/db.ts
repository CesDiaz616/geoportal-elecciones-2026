import "server-only";
import { Pool } from "pg";

/**
 * Un solo pool por proceso. En desarrollo, Next recarga los modulos:
 * guardarlo en globalThis evita abrir una conexion nueva en cada recarga.
 */
const globalConPool = globalThis as unknown as { poolElecciones?: Pool };

export const pool =
  globalConPool.poolElecciones ??
  new Pool({
    connectionString: process.env.DATABASE_URL,
    // Supabase entrega una cadena con certificado intermedio que `pg` no valida.
    // La conexion sigue cifrada; el sitio nunca expone credenciales al navegador.
    ssl: { rejectUnauthorized: false },
    max: 4,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 15_000,
    allowExitOnIdle: true,
  });

if (process.env.NODE_ENV !== "production") {
  globalConPool.poolElecciones = pool;
}

/** Devuelve la primera fila de una consulta. */
export async function unaFila<T>(sql: string, params: unknown[] = []): Promise<T> {
  const resultado = await pool.query(sql, params);
  return resultado.rows[0] as T;
}

/** Devuelve todas las filas de una consulta. */
export async function filas<T>(sql: string, params: unknown[] = []): Promise<T[]> {
  const resultado = await pool.query(sql, params);
  return resultado.rows as T[];
}
