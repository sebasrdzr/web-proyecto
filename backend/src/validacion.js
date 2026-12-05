// Las mismas reglas que src/utils/validacion.js del front. Se repiten aquí porque
// cualquiera puede saltarse el navegador y llamar a la API directo (Postman, curl...).
// Es una capa extra: la protección principal son las consultas parametrizadas (db.js).

export const MIN_USUARIO = 3;
export const MAX_USUARIO = 30;
export const MAX_PASSWORD = 64;
export const MIN_PASSWORD_NUEVA = 8;
export const MAX_NOMBRE = 100;
export const MAX_DESCRIPCION = 255;

// Lista blanca: solo pasa lo que está aquí
const USUARIO_VALIDO = /^[a-zA-Z0-9._-]+$/;
const TEXTO_VALIDO = /^[\p{L}0-9 .,:¿?¡!()_/@$%-]+$/u;
const tieneComentarioSQL = (valor) => valor.includes('--');

// Devuelven el mensaje de error, o '' si el valor es válido

export function validarUsuario(usuario) {
  const valido =
    typeof usuario === 'string' &&
    usuario.length >= MIN_USUARIO &&
    usuario.length <= MAX_USUARIO &&
    USUARIO_VALIDO.test(usuario) &&
    !tieneComentarioSQL(usuario);

  return valido
    ? ''
    : `Usuario no válido: usa de ${MIN_USUARIO} a ${MAX_USUARIO} letras, números, punto, guion o guion bajo.`;
}

export function validarTexto(texto, campo, max) {
  if (typeof texto !== 'string' || !texto.trim()) return `El campo ${campo} no puede estar vacío.`;
  if (texto.length > max) return `El campo ${campo} admite máximo ${max} caracteres.`;
  if (!TEXTO_VALIDO.test(texto) || tieneComentarioSQL(texto)) {
    return `Entrada bloqueada en el campo ${campo}: solo se permiten letras, números, espacios y . , : ¿ ? ¡ ! ( ) - _ / @ $ %`;
  }
  return '';
}

// Lee nombre y descripción del cuerpo de la petición: { datos } o { error }
export function leerRegistro(cuerpo) {
  const nombre = typeof cuerpo?.nombre === 'string' ? cuerpo.nombre.trim() : cuerpo?.nombre;
  const descripcion = typeof cuerpo?.descripcion === 'string' ? cuerpo.descripcion.trim() : cuerpo?.descripcion;
  const error =
    validarTexto(nombre, 'Nombre', MAX_NOMBRE) || validarTexto(descripcion, 'Descripción', MAX_DESCRIPCION);
  return error ? { error } : { datos: { nombre, descripcion } };
}

export function validarPassword(password) {
  if (typeof password !== 'string') {
    return 'La contraseña no es válida.';
  }

  if (password.length < MIN_PASSWORD_NUEVA || password.length > MAX_PASSWORD) {
    return `La contraseña debe tener entre ${MIN_PASSWORD_NUEVA} y ${MAX_PASSWORD} caracteres.`;
  }

  // bcrypt solo procesa hasta 72 bytes
  if (Buffer.byteLength(password, 'utf8') > 72) {
    return 'La contraseña supera el límite permitido por bcrypt.';
  }

  return '';
}
