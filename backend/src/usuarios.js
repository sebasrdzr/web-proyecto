// /api/usuarios: el admin administra las cuentas de la aplicación (no las de PostgreSQL).
// Al cambiar el rol, el estado o la contraseña de una cuenta se sube su token_version,
// así que las sesiones que tenía abiertas dejan de servir.
import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { autenticar, permitir } from './auth.js';
import { pool } from './db.js';
import { anotar } from './bitacora.js';
import { ROLES_VALIDOS } from './permisos.js';
import {
  validarUsuario,
  validarPassword,
} from './validacion.js';

export const rutasUsuarios = Router();

function leerId(texto) {
  const id = /^\d{1,10}$/.test(texto) ? Number(texto) : NaN;
  return Number.isInteger(id) && id >= 1 && id <= 2147483647
    ? id
    : null;
}

async function protegerUltimoAdmin(client, id) {
  const { rows } = await client.query(
    `SELECT id
       FROM usuarios
      WHERE rol = 'admin' AND activo = TRUE
      FOR UPDATE`,
  );

  if (rows.length <= 1 && rows.some((admin) => admin.id === id)) {
    const error = new Error(
      'No puedes quitar o desactivar al último administrador.',
    );
    error.status = 409;
    throw error;
  }
}

async function registrar(client, req, usuario, accion) {
  await client.query(
    `INSERT INTO bitacora (usuario, accion, ip)
     VALUES ($1, $2, $3)`,
    [usuario, accion, req.ip],
  );
}

function responderError(res, error) {
  if (error.code === '23505') {
    return res.status(409).json({
      mensaje: 'Ya existe una cuenta con ese nombre de usuario.',
    });
  }

  if (error.status) {
    return res.status(error.status).json({
      mensaje: error.message,
    });
  }

  throw error;
}

rutasUsuarios.use(autenticar, permitir('gestionarUsuarios'));

// Consultar cuentas. Nunca se devuelve password_hash.
rutasUsuarios.get('/', async (req, res) => {
  const { rows } = await pool.query(
    `SELECT id, usuario, rol, activo, intentos_fallidos,
            bloqueado_hasta, creado_en
       FROM usuarios
      ORDER BY id`,
  );

  res.json(rows);
});

// Crear cuenta.
rutasUsuarios.post('/', async (req, res) => {
  const usuario = typeof req.body?.usuario === 'string'
    ? req.body.usuario.trim()
    : '';

  const password = req.body?.password;
  const rol = req.body?.rol;

  const errorUsuario = validarUsuario(usuario);
  const errorPassword = validarPassword(password);

  if (errorUsuario || errorPassword) {
    return res.status(400).json({
      mensaje: errorUsuario || errorPassword,
    });
  }

  if (!ROLES_VALIDOS.includes(rol)) {
    return res.status(400).json({
      mensaje: 'El rol seleccionado no es válido.',
    });
  }

  const hash = await bcrypt.hash(password, 12);

  try {
    const { rows: [nuevo] } = await pool.query(
      `INSERT INTO usuarios (usuario, password_hash, rol)
       VALUES ($1, $2, $3)
       RETURNING id, usuario, rol, activo, creado_en`,
      [usuario, hash, rol],
    );

    await anotar(
      req,
      req.usuario.usuario,
      `Creó la cuenta ${usuario} con rol ${rol}`,
    );

    res.status(201).json(nuevo);
  } catch (error) {
    responderError(res, error);
  }
});

// Cambiar el rol de una cuenta.
rutasUsuarios.patch('/:id/rol', async (req, res) => {
  const id = leerId(req.params.id);
  const rol = req.body?.rol;

  if (!id) {
    return res.status(400).json({ mensaje: 'ID no válido.' });
  }

  if (!ROLES_VALIDOS.includes(rol)) {
    return res.status(400).json({ mensaje: 'Rol no válido.' });
  }

  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const { rows: [cuenta] } = await client.query(
      'SELECT id, usuario, rol, activo FROM usuarios WHERE id = $1 FOR UPDATE',
      [id],
    );

    if (!cuenta) {
      await client.query('ROLLBACK');
      return res.status(404).json({ mensaje: 'Cuenta no encontrada.' });
    }

    if (cuenta.rol === 'admin' && cuenta.activo && rol !== 'admin') {
      await protegerUltimoAdmin(client, id);
    }

    const { rows: [actualizada] } = await client.query(
      `UPDATE usuarios
          SET rol = $1, token_version = token_version + 1
        WHERE id = $2
        RETURNING id, usuario, rol, activo`,
      [rol, id],
    );

    await registrar(
      client,
      req,
      req.usuario.usuario,
      `Cambió el rol de ${cuenta.usuario}: ${cuenta.rol} -> ${rol}`,
    );

    await client.query('COMMIT');
    res.json(actualizada);
  } catch (error) {
    await client.query('ROLLBACK');
    responderError(res, error);
  } finally {
    client.release();
  }
});

// Activar o desactivar una cuenta.
rutasUsuarios.patch('/:id/estado', async (req, res) => {
  const id = leerId(req.params.id);
  const activo = req.body?.activo;

  if (!id || typeof activo !== 'boolean') {
    return res.status(400).json({
      mensaje: 'ID o estado no válido.',
    });
  }

  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const { rows: [cuenta] } = await client.query(
      'SELECT id, usuario, rol, activo FROM usuarios WHERE id = $1 FOR UPDATE',
      [id],
    );

    if (!cuenta) {
      await client.query('ROLLBACK');
      return res.status(404).json({ mensaje: 'Cuenta no encontrada.' });
    }

    if (cuenta.rol === 'admin' && cuenta.activo && !activo) {
      await protegerUltimoAdmin(client, id);
    }

    const { rows: [actualizada] } = await client.query(
      `UPDATE usuarios
          SET activo = $1, token_version = token_version + 1
        WHERE id = $2
        RETURNING id, usuario, rol, activo`,
      [activo, id],
    );

    await registrar(
      client,
      req,
      req.usuario.usuario,
      `${activo ? 'Activó' : 'Desactivó'} la cuenta ${cuenta.usuario}`,
    );

    await client.query('COMMIT');
    res.json(actualizada);
  } catch (error) {
    await client.query('ROLLBACK');
    responderError(res, error);
  } finally {
    client.release();
  }
});

// Restablecer contraseña.
rutasUsuarios.patch('/:id/password', async (req, res) => {
  const id = leerId(req.params.id);
  const password = req.body?.password;

  if (!id) {
    return res.status(400).json({ mensaje: 'ID no válido.' });
  }

  const errorPassword = validarPassword(password);

  if (errorPassword) {
    return res.status(400).json({ mensaje: errorPassword });
  }

  const hash = await bcrypt.hash(password, 12);

  const { rows: [cuenta] } = await pool.query(
    `UPDATE usuarios
        SET password_hash = $1,
            token_version = token_version + 1,
            intentos_fallidos = 0,
            bloqueado_hasta = NULL
      WHERE id = $2
      RETURNING id, usuario`,
    [hash, id],
  );

  if (!cuenta) {
    return res.status(404).json({ mensaje: 'Cuenta no encontrada.' });
  }

  await anotar(
    req,
    req.usuario.usuario,
    `Restableció la contraseña de ${cuenta.usuario}`,
  );

  res.json({ mensaje: 'Contraseña actualizada correctamente.' });
});

// Eliminar cuenta.
rutasUsuarios.delete('/:id', async (req, res) => {
  const id = leerId(req.params.id);

  if (!id) {
    return res.status(400).json({ mensaje: 'ID no válido.' });
  }

  if (id === req.usuario.id) {
    return res.status(409).json({
      mensaje: 'No puedes eliminar tu propia cuenta.',
    });
  }

  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const { rows: [cuenta] } = await client.query(
      'SELECT id, usuario, rol, activo FROM usuarios WHERE id = $1 FOR UPDATE',
      [id],
    );

    if (!cuenta) {
      await client.query('ROLLBACK');
      return res.status(404).json({ mensaje: 'Cuenta no encontrada.' });
    }

    if (cuenta.rol === 'admin' && cuenta.activo) {
      await protegerUltimoAdmin(client, id);
    }

    await registrar(
      client,
      req,
      req.usuario.usuario,
      `Eliminó la cuenta ${cuenta.usuario} (rol ${cuenta.rol})`,
    );

    await client.query('DELETE FROM usuarios WHERE id = $1', [id]);

    await client.query('COMMIT');
    res.status(204).end();
  } catch (error) {
    await client.query('ROLLBACK');
    responderError(res, error);
  } finally {
    client.release();
  }
});
