// Crea un usuario (o le cambia la contraseña y el rol si ya existe) con la contraseña hasheada.
//
//   npm run crear-usuario -- <usuario> <rol>                           rol: admin o usuario
//   docker compose exec backend node scripts/crear-usuario.js admin admin    (en la VM)
//
// La contraseña se pide en la terminal y no se muestra, para que no quede en pantalla ni en el historial.
// Es el readline clásico a propósito: el de 'node:readline/promises' ignora _writeToOutput y la mostraría.
import readline from 'node:readline';
import bcrypt from 'bcryptjs';
import { consulta, pool } from '../src/db.js';
import { PERMISOS } from '../src/permisos.js';
import { MAX_PASSWORD, MIN_PASSWORD_NUEVA, validarUsuario } from '../src/validacion.js';

const [usuario, rol] = process.argv.slice(2);

function salir(mensaje) {
  console.error(mensaje);
  process.exit(1);
}

if (!usuario || !rol) salir('Uso: npm run crear-usuario -- <usuario> <rol>   (rol: admin o usuario)');
const errorUsuario = validarUsuario(usuario);
if (errorUsuario) salir(errorUsuario);
if (!Object.hasOwn(PERMISOS, rol)) salir(`Rol no válido: usa ${Object.keys(PERMISOS).join(' o ')}.`);

const esTerminal = Boolean(process.stdin.isTTY);
const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: esTerminal });
let ocultar = false;
const escribirOriginal = rl._writeToOutput?.bind(rl);
// Mientras se escribe la contraseña no se muestra nada (como en Linux)
rl._writeToOutput = (texto) => {
  if (!ocultar) escribirOriginal?.(texto);
};
// Lee las respuestas línea por línea sin perder ninguna (también si llegan por tubería)
const lineas = rl[Symbol.asyncIterator]();

async function preguntarOculto(texto) {
  process.stdout.write(texto);
  ocultar = esTerminal;
  try {
    const { value, done } = await lineas.next();
    return done ? '' : value;
  } finally {
    ocultar = false;
    if (esTerminal) process.stdout.write('\n');
  }
}

const password = await preguntarOculto(`Contraseña para ${usuario}: `);
const confirmacion = await preguntarOculto('Repítela: ');
rl.close();

if (password !== confirmacion) salir('Las contraseñas no coinciden.');
if (password.length < MIN_PASSWORD_NUEVA || password.length > MAX_PASSWORD) {
  salir(`La contraseña debe tener entre ${MIN_PASSWORD_NUEVA} y ${MAX_PASSWORD} caracteres.`);
}

const hash = await bcrypt.hash(password, 12);
const { rows: [creado] } = await consulta(
  `INSERT INTO usuarios (usuario, password_hash, rol) VALUES ($1, $2, $3)
   ON CONFLICT (usuario) DO UPDATE
     SET password_hash = EXCLUDED.password_hash, rol = EXCLUDED.rol,
         intentos_fallidos = 0, bloqueado_hasta = NULL
   RETURNING (xmax = 0) AS nuevo`,
  [usuario, hash, rol],
);

console.log(`${creado.nuevo ? 'Usuario creado' : 'Usuario actualizado'}: ${usuario} (${rol})`);
await pool.end();
