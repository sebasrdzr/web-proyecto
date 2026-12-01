import { Router } from 'express';
import { anotar } from './bitacora.js';
import { autenticar, permitir } from './auth.js';
import { consulta } from './db.js';
import { CAMPOS_POR_ROL, soloCampos } from './permisos.js';
import { leerRegistro } from './validacion.js';

export const rutasItems = Router();

const SELECCION = `
  SELECT i.id, i.nombre, i.descripcion, u.usuario AS creado_por, i.actualizado_en
    FROM items i
    LEFT JOIN usuarios u ON u.id = i.creado_por`;

// Solo acepta ids que sean números enteros positivos válidos para PostgreSQL
function leerId(texto) {
  const id = /^\d{1,10}$/.test(texto) ? Number(texto) : NaN;
  return id >= 1 && id <= 2147483647 ? id : null;
}

// GET /api/items: cada rol recibe solo los campos que puede ver
rutasItems.get('/', autenticar, async (req, res) => {
  const { rows } = await consulta(`${SELECCION} ORDER BY i.id`);
  const campos = CAMPOS_POR_ROL[req.usuario.rol] ?? CAMPOS_POR_ROL.usuario;
  res.json(rows.map((fila) => soloCampos(fila, campos)));
});

// POST /api/items
rutasItems.post('/', autenticar, permitir('crear'), async (req, res) => {
  const { datos, error } = leerRegistro(req.body);
  if (error) return res.status(400).json({ mensaje: error });

  const { rows: [item] } = await consulta(
    `INSERT INTO items (nombre, descripcion, creado_por) VALUES ($1, $2, $3)
     RETURNING id, nombre, descripcion, actualizado_en`,
    [datos.nombre, datos.descripcion, req.usuario.id],
  );
  await anotar(req, req.usuario.usuario, `Creó el registro #${item.id} (${item.nombre})`);
  res.status(201).json({ ...item, creado_por: req.usuario.usuario });
});

// PUT /api/items/:id
rutasItems.put('/:id', autenticar, permitir('editar'), async (req, res) => {
  const id = leerId(req.params.id);
  if (!id) return res.status(404).json({ mensaje: 'El registro no existe.' });
  const { datos, error } = leerRegistro(req.body);
  if (error) return res.status(400).json({ mensaje: error });

  const { rows: [item] } = await consulta(
    `UPDATE items SET nombre = $1, descripcion = $2, actualizado_en = now()
      WHERE id = $3
  RETURNING id, nombre, descripcion, actualizado_en`,
    [datos.nombre, datos.descripcion, id],
  );
  if (!item) return res.status(404).json({ mensaje: 'El registro no existe.' });

  await anotar(req, req.usuario.usuario, `Editó el registro #${id} (${item.nombre})`);
  res.json(item);
});

// DELETE /api/items/:id
rutasItems.delete('/:id', autenticar, permitir('eliminar'), async (req, res) => {
  const id = leerId(req.params.id);
  if (!id) return res.status(404).json({ mensaje: 'El registro no existe.' });

  const { rows: [item] } = await consulta('DELETE FROM items WHERE id = $1 RETURNING nombre', [id]);
  if (!item) return res.status(404).json({ mensaje: 'El registro no existe.' });

  await anotar(req, req.usuario.usuario, `Eliminó el registro #${id} (${item.nombre})`);
  res.status(204).end();
});
