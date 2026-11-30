// Validación en el front: es la primera capa contra inyección SQL.
// La protección real está en el back (consultas parametrizadas), porque
// cualquiera puede saltarse el navegador y llamar a la API directo.
//
// Se usa una lista blanca: solo pasa lo que está permitido aquí y todo lo
// demás se rechaza. Así quedan fuera las comillas, el punto y coma, =, *, #,
// < > y demás símbolos con los que se arma una inyección.

export const MIN_USUARIO = 3;
export const MAX_USUARIO = 30;
export const MAX_PASSWORD = 64; // bcrypt solo toma en cuenta los primeros 72 bytes
export const MAX_NOMBRE = 100;
export const MAX_DESCRIPCION = 255;

// Usuario: letras sin acento, números, punto, guion bajo y guion
const USUARIO_VALIDO = /^[a-zA-Z0-9._-]+$/;

// Texto: cualquier letra (incluye á, é, ñ, ü), números, espacios y puntuación básica
const TEXTO_VALIDO = /^[\p{L}0-9 .,:¿?¡!()_/@$%-]+$/u;

// "--" abre un comentario en SQL
const tieneComentarioSQL = (valor) => valor.includes('--');

// Devuelven el mensaje de error, o '' si el valor es válido.

export function validarUsuario(usuario) {
  const valido =
    usuario.length >= MIN_USUARIO &&
    usuario.length <= MAX_USUARIO &&
    USUARIO_VALIDO.test(usuario) &&
    !tieneComentarioSQL(usuario);

  return valido
    ? ''
    : `Usuario no válido: usa de ${MIN_USUARIO} a ${MAX_USUARIO} letras, números, punto, guion o guion bajo.`;
}

export function validarTexto(texto, campo, max) {
  if (!texto) return `El campo ${campo} no puede estar vacío.`;
  if (texto.length > max) return `El campo ${campo} admite máximo ${max} caracteres.`;
  if (!TEXTO_VALIDO.test(texto) || tieneComentarioSQL(texto)) {
    return `Entrada bloqueada en el campo ${campo}: solo se permiten letras, números, espacios y . , : ¿ ? ¡ ! ( ) - _ / @ $ %`;
  }
  return '';
}
