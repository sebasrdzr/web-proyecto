// Back simulado: SOLO para desarrollar y enseñar el front mientras no existe el back real.
// Responde en las mismas rutas y con el mismo formato que describe el README, pero no
// tiene base de datos (todo vive en memoria), no hashea contraseñas, sus tokens son
// falsos y no usa HTTPS. No cumple ningún requisito del back.
//
// Uso: `npm run mock` en una terminal y `npm run dev` en otra.
// Para quitarlo cuando exista el back real: borra la carpeta mock/, el script "mock"
// de package.json y su sección en el README. Nada del front lo importa.

import http from 'node:http';

const PUERTO = Number(process.env.PUERTO) || 3000;
const MAX_INTENTOS = 5;
const BLOQUEO_MS = 60 * 1000;

// En el back real las contraseñas se guardan hasheadas con bcrypt y el token es un JWT firmado
const USUARIOS = [
  { usuario: 'admin', password: 'Admin123', rol: 'admin', token: 'token-simulado-admin' },
  { usuario: 'maria', password: 'Maria123', rol: 'usuario', token: 'token-simulado-maria' },
  { usuario: 'editor', password: 'Editor123', rol: 'editor', token: 'token-simulado-editor' },
  { usuario: 'lector', password: 'Lector123', rol: 'lectura', token: 'token-simulado-lector' },
];

// Qué puede hacer cada rol. Debe coincidir con src/roles.js y backend/src/permisos.js:
// allá el front solo esconde botones, aquí es donde se permite o se rechaza (403).
const PERMISOS = {
  admin: { crear: true, editar: true, eliminar: true, verBitacora: true },
  editor: { crear: true, editar: true, eliminar: false, verBitacora: false },
  usuario: { crear: true, editar: false, eliminar: false, verBitacora: false },
  lectura: { crear: false, editar: false, eliminar: false, verBitacora: false },
};

// Campos que recibe cada rol en GET /items: el back decide qué datos salen, no el front
const CAMPOS_POR_ROL = {
  admin: ['id', 'nombre', 'descripcion', 'creado_por', 'actualizado_en'],
  editor: ['id', 'nombre', 'descripcion', 'creado_por', 'actualizado_en'],
  usuario: ['id', 'nombre', 'descripcion', 'actualizado_en'],
  lectura: ['id', 'nombre', 'descripcion', 'actualizado_en'],
};

// CORS: solo se aceptan peticiones de páginas abiertas en este equipo.
// El back real debe permitir únicamente los dominios de su front (por ejemplo, el de Vercel).
const ORIGEN_PERMITIDO = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;

// ---------- Datos de ejemplo (vuelven a este estado cada vez que se reinicia) ----------

const haceMinutos = (min) => new Date(Date.now() - min * 60 * 1000).toISOString();

let items = [
  { id: 1, nombre: 'Servidor principal', descripcion: 'Ubuntu Server con la base de datos del proyecto', creado_por: 'admin', actualizado_en: haceMinutos(4400) },
  { id: 2, nombre: 'Respaldo semanal', descripcion: 'Copia cifrada de la base de datos, domingos a las 2:00', creado_por: 'admin', actualizado_en: haceMinutos(1500) },
  { id: 3, nombre: 'Carpeta compartida', descripcion: 'Documentos del equipo por SFTP', creado_por: 'admin', actualizado_en: haceMinutos(320) },
  { id: 4, nombre: 'Certificado SSL', descripcion: 'Renovar antes de que venza', creado_por: 'admin', actualizado_en: haceMinutos(95) },
  { id: 5, nombre: 'Política de contraseñas', descripcion: 'Mínimo 12 caracteres, guardadas con bcrypt', creado_por: 'admin', actualizado_en: haceMinutos(8) },
];
let siguienteId = items.length + 1;

// Bitácora, de la más reciente a la más antigua (los registros de ejemplo van del más antiguo al más nuevo)
const bitacora = items
  .map((item) => ({ id: item.id, fecha: item.actualizado_en, usuario: item.creado_por, accion: `Creó el registro #${item.id} (${item.nombre})` }))
  .reverse();
let siguienteLog = bitacora.length + 1;

const intentos = new Map(); // usuario -> { fallidos, bloqueadoHasta }

function anotar(usuario, accion) {
  bitacora.unshift({ id: siguienteLog++, fecha: new Date().toISOString(), usuario: usuario || '(vacío)', accion });
}

// ---------- Rutas ----------

async function atender(req, res, ruta) {
  if (req.method === 'POST' && ruta === '/login') return iniciarSesion(req, res);

  const sesion = sesionDelToken(req.headers.authorization);
  if (!sesion) return responder(res, 401, { mensaje: 'Token inválido o vencido.' });
  const puede = PERMISOS[sesion.rol];

  if (req.method === 'POST' && ruta === '/logout') {
    anotar(sesion.usuario, 'Cerró sesión');
    return responder(res, 204);
  }

  if (req.method === 'GET' && ruta === '/items') {
    const campos = CAMPOS_POR_ROL[sesion.rol];
    return responder(res, 200, items.map((item) => soloCampos(item, campos)));
  }

  if (req.method === 'GET' && ruta === '/logs') {
    return puede.verBitacora ? responder(res, 200, bitacora) : prohibido(res);
  }

  if (req.method === 'POST' && ruta === '/items') {
    return puede.crear ? crearRegistro(req, res, sesion) : prohibido(res);
  }

  const coincidencia = ruta.match(/^\/items\/(\d+)$/);
  if (coincidencia && req.method === 'PUT') {
    return puede.editar ? editarRegistro(req, res, sesion, Number(coincidencia[1])) : prohibido(res);
  }
  if (coincidencia && req.method === 'DELETE') {
    return puede.eliminar ? eliminarRegistro(res, sesion, Number(coincidencia[1])) : prohibido(res);
  }

  return responder(res, 404, { mensaje: 'Ruta no encontrada.' });
}

async function iniciarSesion(req, res) {
  const cuerpo = await leerJson(req);
  const usuario = String(cuerpo.usuario ?? '');
  const password = String(cuerpo.password ?? '');
  const ahora = Date.now();
  const registro = intentos.get(usuario) ?? { fallidos: 0, bloqueadoHasta: 0 };

  if (registro.bloqueadoHasta > ahora) {
    anotar(usuario, 'Intentó entrar con la cuenta bloqueada');
    return responder(res, 429, { mensaje: 'Demasiados intentos fallidos. Espera un minuto.' });
  }

  const cuenta = USUARIOS.find((u) => u.usuario === usuario);
  if (!cuenta || cuenta.password !== password) {
    registro.fallidos += 1;
    if (registro.fallidos >= MAX_INTENTOS) {
      intentos.set(usuario, { fallidos: 0, bloqueadoHasta: ahora + BLOQUEO_MS });
      anotar(usuario, `Cuenta bloqueada 1 minuto tras ${MAX_INTENTOS} intentos fallidos`);
      return responder(res, 429, { mensaje: 'Demasiados intentos fallidos. Espera un minuto.' });
    }
    intentos.set(usuario, registro);
    anotar(usuario, `Intento de inicio de sesión fallido (${registro.fallidos} de ${MAX_INTENTOS})`);
    return responder(res, 401, { mensaje: 'Usuario o contraseña incorrectos.' });
  }

  intentos.delete(usuario);
  anotar(usuario, 'Inició sesión');
  return responder(res, 200, { token: cuenta.token, rol: cuenta.rol });
}

async function crearRegistro(req, res, sesion) {
  const datos = await leerJson(req);
  const error = validarRegistro(datos);
  if (error) return responder(res, 400, { mensaje: error });

  const item = {
    id: siguienteId++,
    nombre: datos.nombre.trim(),
    descripcion: datos.descripcion.trim(),
    creado_por: sesion.usuario,
    actualizado_en: new Date().toISOString(),
  };
  items.push(item);
  anotar(sesion.usuario, `Creó el registro #${item.id} (${item.nombre})`);
  return responder(res, 201, item);
}

async function editarRegistro(req, res, sesion, id) {
  const datos = await leerJson(req);
  const item = items.find((i) => i.id === id);
  if (!item) return responder(res, 404, { mensaje: 'El registro no existe.' });
  const error = validarRegistro(datos);
  if (error) return responder(res, 400, { mensaje: error });

  item.nombre = datos.nombre.trim();
  item.descripcion = datos.descripcion.trim();
  item.actualizado_en = new Date().toISOString();
  anotar(sesion.usuario, `Editó el registro #${id} (${item.nombre})`);
  return responder(res, 200, item);
}

function eliminarRegistro(res, sesion, id) {
  const item = items.find((i) => i.id === id);
  if (!item) return responder(res, 404, { mensaje: 'El registro no existe.' });

  items = items.filter((i) => i.id !== id);
  anotar(sesion.usuario, `Eliminó el registro #${id} (${item.nombre})`);
  return responder(res, 204);
}

// ---------- Utilidades ----------

function sesionDelToken(cabecera = '') {
  const token = cabecera.startsWith('Bearer ') ? cabecera.slice('Bearer '.length) : '';
  return USUARIOS.find((u) => u.token === token) ?? null;
}

function validarRegistro({ nombre, descripcion }) {
  const conTexto = (valor) => typeof valor === 'string' && valor.trim() !== '';
  if (!conTexto(nombre) || !conTexto(descripcion)) return 'Nombre y descripción son obligatorios.';
  if (nombre.length > 100 || descripcion.length > 255) return 'El nombre admite 100 caracteres y la descripción 255.';
  return '';
}

function soloCampos(item, campos) {
  return Object.fromEntries(campos.map((campo) => [campo, item[campo]]));
}

function prohibido(res) {
  return responder(res, 403, { mensaje: 'Tu rol no tiene permiso para esto.' });
}

function responder(res, estado, cuerpo) {
  res.writeHead(estado, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(cuerpo === undefined ? undefined : JSON.stringify(cuerpo));
}

function leerJson(req) {
  return new Promise((resolve) => {
    let texto = '';
    req.setEncoding('utf8');
    req.on('data', (parte) => {
      texto += parte;
    });
    req.on('end', () => {
      try {
        const datos = texto ? JSON.parse(texto) : {};
        resolve(datos && typeof datos === 'object' ? datos : {});
      } catch {
        resolve({});
      }
    });
  });
}

function permitirOrigen(req, res) {
  const origen = req.headers.origin;
  if (!origen || !ORIGEN_PERMITIDO.test(origen)) return;
  res.setHeader('Access-Control-Allow-Origin', origen);
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.setHeader('Access-Control-Max-Age', '600');
  res.setHeader('Vary', 'Origin');
}

// ---------- Servidor ----------

const servidor = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  permitirOrigen(req, res);

  // En la terminal se muestran los cambios y los errores (las consultas de cada 5 s no)
  res.on('finish', () => {
    const esConsulta = req.method === 'GET' || req.method === 'OPTIONS';
    if (!esConsulta || res.statusCode >= 400) {
      console.log(`[${new Date().toLocaleTimeString('es')}] ${req.method} ${url.pathname} -> ${res.statusCode}`);
    }
  });

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    return res.end();
  }

  if (!url.pathname.startsWith('/api/')) {
    return responder(res, 404, { mensaje: 'Este es el back simulado. La página se abre con npm run dev.' });
  }

  try {
    await atender(req, res, url.pathname.slice('/api'.length));
  } catch (err) {
    console.error(err);
    responder(res, 500, { mensaje: 'Error interno del back simulado.' });
  }
});

servidor.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error(`El puerto ${PUERTO} ya está ocupado (¿hay otro back corriendo?). Detenlo o usa otro puerto con la variable PUERTO.`);
    process.exit(1);
  }
  throw err;
});

// Escucha solo en este equipo: no queda expuesto a la red
servidor.listen(PUERTO, 'localhost', () => {
  console.log(`Back simulado listo en http://localhost:${PUERTO}/api`);
  console.log('Usuarios de prueba: admin / Admin123 (administrador) y maria / Maria123 (usuario)');
  console.log('Los datos viven en memoria: al detenerlo (Ctrl+C) vuelven los datos de ejemplo.\n');
});
