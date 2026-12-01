// Configuración leída de variables de entorno (archivo .env en desarrollo, Docker en producción).
// Los secretos nunca se escriben en el código.

function requerida(nombre) {
  const valor = process.env[nombre];
  if (!valor) {
    console.error(`Falta la variable de entorno ${nombre}. Copia backend/.env.example como backend/.env y llénala.`);
    process.exit(1);
  }
  return valor;
}

const jwtSecreto = requerida('JWT_SECRETO');
if (jwtSecreto.length < 32) {
  console.error('JWT_SECRETO es demasiado corto: usa al menos 32 caracteres aleatorios.');
  process.exit(1);
}

export const config = {
  host: process.env.HOST || 'localhost',
  puerto: Number(process.env.PUERTO) || 3000,

  db: {
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT) || 5432,
    database: process.env.DB_NOMBRE || 'proyecto',
    user: process.env.DB_USUARIO || 'app_proyecto',
    password: requerida('DB_PASSWORD'),
  },

  jwtSecreto,
  jwtExpira: process.env.JWT_EXPIRA || '1h',

  // Dominios del front que pueden llamar a la API desde el navegador (CORS)
  origenesPermitidos: (process.env.ORIGENES_PERMITIDOS || 'http://localhost:5173')
    .split(',')
    .map((origen) => origen.trim())
    .filter(Boolean),

  // Bloqueo de cuentas por intentos fallidos
  maxIntentos: Number(process.env.MAX_INTENTOS) || 5,
  bloqueoMinutos: Number(process.env.BLOQUEO_MINUTOS) || 15,

  // Límite de intentos de login por IP en 15 minutos (aparte del bloqueo por cuenta)
  limiteLoginPorIp: Number(process.env.LIMITE_LOGIN_POR_IP) || 20,

  // 1 cuando el back está detrás de nginx, para registrar la IP real del cliente
  confiarEnProxy: Number(process.env.CONFIAR_EN_PROXY) || 0,
};
