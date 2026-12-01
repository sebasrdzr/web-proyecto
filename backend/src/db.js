import pg from 'pg';
import { config } from './config.js';

export const pool = new pg.Pool({ ...config.db, max: 10 });

// Todas las consultas van con parámetros ($1, $2...): PostgreSQL recibe el SQL y los
// datos por separado, así que lo que escriba el usuario nunca se ejecuta como SQL.
// Esta es la protección real contra inyección SQL.
export function consulta(sql, valores = []) {
  return pool.query(sql, valores);
}
