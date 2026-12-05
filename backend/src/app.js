import cors from 'cors';
import express from 'express';
import { rateLimit } from 'express-rate-limit';
import helmet from 'helmet';
import { autenticar, cerrarSesion, iniciarSesion, permitir } from './auth.js';
import { listarBitacora } from './bitacora.js';
import { config } from './config.js';
import { consulta } from './db.js';
import { rutasItems } from './items.js';
import { rutasUsuarios } from './usuarios.js';

export const app = express();

if (config.confiarEnProxy) app.set('trust proxy', config.confiarEnProxy);

app.use(helmet()); // cabeceras de seguridad (y quita "X-Powered-By: Express")
app.use(
  cors({
    origin: config.origenesPermitidos, // solo estos dominios pueden llamar a la API desde un navegador
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
    allowedHeaders: ['Content-Type', 'Authorization'],
    maxAge: 600,
  }),
);
app.use(express.json({ limit: '10kb' }));

// En la consola del servidor quedan los cambios y los errores (las consultas de cada 5 s no)
app.use((req, res, next) => {
  const inicio = Date.now();
  res.on('finish', () => {
    if (req.method !== 'GET' || res.statusCode >= 400) {
      console.log(`${new Date().toISOString()} ${req.ip} ${req.method} ${req.originalUrl} ${res.statusCode} ${Date.now() - inicio}ms`);
    }
  });
  next();
});

// Límite general por IP (la página consulta cada 5 s, así que sobra margen)
app.use('/api', rateLimit({ windowMs: 60 * 1000, limit: 300, standardHeaders: 'draft-7', legacyHeaders: false }));

const limiteLogin = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: config.limiteLoginPorIp,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { mensaje: 'Demasiados intentos de inicio de sesión desde esta red. Intenta más tarde.' },
});

app.get('/api/salud', async (req, res) => {
  await consulta('SELECT 1');
  res.json({ ok: true });
});

app.post('/api/login', limiteLogin, iniciarSesion);
app.post('/api/logout', autenticar, cerrarSesion);
app.use('/api/items', rutasItems);
app.use('/api/usuarios', rutasUsuarios); // administración de cuentas (solo admin)
app.get('/api/logs', autenticar, permitir('verBitacora'), listarBitacora);

app.use((req, res) => {
  res.status(404).json({ mensaje: 'Ruta no encontrada.' });
});

// Errores: al cliente nunca se le manda el detalle (ni mensajes de la base de datos)
// eslint-disable-next-line no-unused-vars -- Express reconoce el manejador de errores por sus 4 parámetros
app.use((err, req, res, next) => {
  if (err.type === 'entity.parse.failed') return res.status(400).json({ mensaje: 'El cuerpo no es JSON válido.' });
  if (err.type === 'entity.too.large') return res.status(413).json({ mensaje: 'La petición es demasiado grande.' });
  console.error(err);
  res.status(500).json({ mensaje: 'Error interno del servidor.' });
});
