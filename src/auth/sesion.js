// Sesión guardada en el navegador. El token es lo único que vale para el back;
// el rol y el usuario solo sirven para armar la interfaz. El back debe sacar el
// rol del token, así que cambiarlos aquí no da más permisos.

const CLAVES = ['token', 'rol', 'usuario'];

export function guardarSesion({ token, rol, usuario }) {
  localStorage.setItem('token', token);
  localStorage.setItem('rol', rol);
  localStorage.setItem('usuario', usuario);
}

export function leerSesion() {
  return {
    token: localStorage.getItem('token'),
    rol: localStorage.getItem('rol'),
    usuario: localStorage.getItem('usuario'),
  };
}

export function borrarSesion() {
  CLAVES.forEach((clave) => localStorage.removeItem(clave));
}
