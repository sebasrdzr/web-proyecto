// Qué ve y qué puede hacer cada rol en el panel. Para cambiar permisos en el
// front solo se toca este archivo, pero el back tiene que aplicar las mismas
// reglas: si un rol no tiene permiso, debe responder 403 aunque alguien
// modifique el front.

// Columnas que puede mostrar la tabla de registros. La clave es el nombre del
// campo que manda el back.
export const COLUMNAS = {
  id: { titulo: 'ID' },
  nombre: { titulo: 'Nombre' },
  descripcion: { titulo: 'Descripción' },
  creado_por: { titulo: 'Creado por' },
  actualizado_en: { titulo: 'Actualizado', tipo: 'fecha' },
};

export const ROLES = {
  admin: {
    nombre: 'Administrador',
    titulo: 'Panel de administración',
    descripcion: 'Agrega, edita y elimina registros, y revisa la bitácora de auditoría.',
    columnas: ['id', 'nombre', 'descripcion', 'creado_por', 'actualizado_en'],
    puede: { crear: true, editar: true, eliminar: true, verBitacora: true },
  },
  usuario: {
    nombre: 'Usuario',
    titulo: 'Mi panel',
    descripcion: 'Consulta los registros disponibles.',
    columnas: ['nombre', 'descripcion', 'actualizado_en'],
    // Pendiente: decidir si el usuario puede eliminar. Para permitirlo, cambia
    // eliminar a true y actualiza la descripción de arriba.
    puede: { crear: false, editar: false, eliminar: false, verBitacora: false },
  },
};

// Un rol desconocido (o alterado a mano) recibe los permisos más bajos
export function obtenerRol(rol) {
  const clave = Object.hasOwn(ROLES, rol) ? rol : 'usuario';
  return { clave, ...ROLES[clave] };
}
