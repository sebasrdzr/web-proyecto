import { consulta } from './db.js';

// Anota un movimiento en la bitácora de auditoría (quién, qué y desde qué IP)
export async function anotar(req, usuario, accion) {
  await consulta('INSERT INTO bitacora (usuario, accion, ip) VALUES ($1, $2, $3)', [
    String(usuario || '(vacío)').slice(0, 30),
    String(accion).slice(0, 500),
    req.ip ?? null,
  ]);
}

export async function listarBitacora(req, res) {
  const { rows } = await consulta(
    'SELECT id, fecha, usuario, accion, ip FROM bitacora ORDER BY fecha DESC, id DESC LIMIT 200',
  );
  res.json(rows);
}
