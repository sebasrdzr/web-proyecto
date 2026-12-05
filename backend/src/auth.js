
import { randomUUID } from 'node:crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { anotar } from './bitacora.js';
import { config } from './config.js';
import { consulta } from './db.js';
import { PERMISOS } from './permisos.js';
import { MAX_PASSWORD, validarUsuario } from './validacion.js';

const HASH_FALSO = bcrypt.hashSync('usuario-que-no-existe', 12);

export async function iniciarSesion(req, res) {
  const usuario = typeof req.body?.usuario === 'string'
    ? req.body.usuario.trim()
    : '';

  const password = typeof req.body?.password === 'string'
    ? req.body.password
    : '';

  const errorUsuario = validarUsuario(usuario);

  if (errorUsuario || !password || password.length > MAX_PASSWORD ||
      Buffer.byteLength(password, 'utf8') > 72) {
    await anotar(req, usuario, 'Intento de inicio de sesión con datos no válidos');
    return res.status(400).json({
      mensaje: errorUsuario || 'Usuario o contraseña no válidos.',
    });
  }

  const { rows } = await consulta(
    `SELECT id, usuario, password_hash, rol, activo,
            token_version, bloqueado_hasta
       FROM usuarios
      WHERE usuario = $1`,
    [usuario],
  );

  const cuenta = rows[0];

  if (cuenta?.bloqueado_hasta > new Date()) {
    await anotar(req, usuario, 'Intentó entrar con la cuenta bloqueada');
    return res.status(429).json({
      mensaje: 'Cuenta bloqueada temporalmente por intentos fallidos.',
    });
  }

  const correcta = await bcrypt.compare(
    password,
    cuenta?.password_hash ?? HASH_FALSO,
  );

  if (!cuenta || !correcta || !cuenta.activo) {
    if (cuenta && cuenta.activo && !correcta) {
      const { rows: [estado] } = await consulta(
        `UPDATE usuarios
            SET intentos_fallidos =
                  CASE WHEN intentos_fallidos + 1 >= $2
                       THEN 0 ELSE intentos_fallidos + 1 END,
                bloqueado_hasta =
                  CASE WHEN intentos_fallidos + 1 >= $2
                       THEN now() + make_interval(mins => $3)
                       ELSE bloqueado_hasta END
          WHERE id = $1
          RETURNING intentos_fallidos, bloqueado_hasta`,
        [cuenta.id, config.maxIntentos, config.bloqueoMinutos],
      );

      if (estado.bloqueado_hasta > new Date()) {
        await anotar(req, usuario, 'Cuenta bloqueada por intentos fallidos');
        return res.status(429).json({
          mensaje: 'Cuenta bloqueada temporalmente por intentos fallidos.',
        });
      }

      await anotar(
        req,
        usuario,
        `Intento fallido (${estado.intentos_fallidos} de ${config.maxIntentos})`,
      );
    } else {
      await anotar(req, usuario, 'Inicio de sesión rechazado');
    }

    return res.status(401).json({
      mensaje: 'Usuario o contraseña incorrectos.',
    });
  }

  await consulta(
    `UPDATE usuarios
        SET intentos_fallidos = 0, bloqueado_hasta = NULL
      WHERE id = $1`,
    [cuenta.id],
  );

  const token = jwt.sign(
    {
      usuario: cuenta.usuario,
      ver: cuenta.token_version,
    },
    config.jwtSecreto,
    {
      algorithm: 'HS256',
      expiresIn: config.jwtExpira,
      subject: String(cuenta.id),
      jwtid: randomUUID(),
    },
  );

  await anotar(req, cuenta.usuario, 'Inició sesión');

  res.json({
    token,
    rol: cuenta.rol,
    usuario: cuenta.usuario,
  });
}

export async function cerrarSesion(req, res) {
  await consulta(
    `INSERT INTO tokens_revocados (jti, expira_en)
     VALUES ($1, to_timestamp($2))
     ON CONFLICT DO NOTHING`,
    [req.token.jti, req.token.exp],
  );

  await consulta(
    'DELETE FROM tokens_revocados WHERE expira_en < now()',
  );

  await anotar(req, req.usuario.usuario, 'Cerró sesión');
  res.status(204).end();
}

export async function autenticar(req, res, next) {
  const cabecera = req.get('authorization') ?? '';
  const token = cabecera.startsWith('Bearer ')
    ? cabecera.slice('Bearer '.length)
    : '';

  if (!token) {
    return res.status(401).json({
      mensaje: 'Falta el token de sesión.',
    });
  }

  let datos;

  try {
    datos = jwt.verify(token, config.jwtSecreto, {
      algorithms: ['HS256'],
    });
  } catch {
    return res.status(401).json({
      mensaje: 'Token inválido o vencido.',
    });
  }

  const { rows } = await consulta(
    `SELECT u.id, u.usuario, u.rol
       FROM usuarios u
      WHERE u.id = $1
        AND u.activo = TRUE
        AND u.token_version = $3
        AND NOT EXISTS (
          SELECT 1
            FROM tokens_revocados t
           WHERE t.jti = $2
        )`,
    [datos.sub, datos.jti, datos.ver],
  );

  if (!rows[0]) {
    return res.status(401).json({
      mensaje: 'La sesión ya no es válida. Inicia sesión nuevamente.',
    });
  }

  req.usuario = rows[0];
  req.token = datos;

  next();
}

const ACCIONES = {
  crear: 'crear un registro',
  editar: 'editar un registro',
  eliminar: 'eliminar un registro',
  verBitacora: 'ver la bitácora',
  gestionarUsuarios: 'administrar usuarios',
};

export function permitir(accion) {
  return async (req, res, next) => {
    if (PERMISOS[req.usuario.rol]?.[accion]) {
      return next();
    }

    await anotar(
      req,
      req.usuario.usuario,
      `Intentó ${ACCIONES[accion] ?? accion} sin permiso`,
    );

    res.status(403).json({
      mensaje: 'Tu rol no tiene permiso para esto.',
    });
  };
}
