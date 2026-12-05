// Qué ve y qué puede hacer cada rol en el panel. Para cambiar permisos en el
// front solo se toca este archivo, pero el back tiene que aplicar las mismas
// reglas (backend/src/permisos.js): si un rol no tiene permiso, responde 403
// aunque alguien modifique el front.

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
    descripcion: 'Control total del sistema y administración de usuarios.',
    columnas: ['id', 'nombre', 'descripcion', 'creado_por', 'actualizado_en'],
    puede: {
      crear: true,
      editar: true,
      eliminar: true,
      verBitacora: true,
      gestionarUsuarios: true,
    },
  },

  editor: {
    nombre: 'Editor',
    titulo: 'Panel de edición',
    descripcion: 'Puede consultar, crear y editar registros.',
    columnas: ['id', 'nombre', 'descripcion', 'creado_por', 'actualizado_en'],
    puede: {
      crear: true,
      editar: true,
      eliminar: false,
      verBitacora: false,
      gestionarUsuarios: false,
    },
  },

  usuario: {
    nombre: 'Usuario',
    titulo: 'Mi panel',
    descripcion: 'Puede consultar y agregar registros.',
    columnas: ['id', 'nombre', 'descripcion', 'actualizado_en'],
    puede: {
      crear: true,
      editar: false,
      eliminar: false,
      verBitacora: false,
      gestionarUsuarios: false,
    },
  },

  lectura: {
    nombre: 'Solo lectura',
    titulo: 'Consulta de registros',
    descripcion: 'Puede consultar la información disponible.',
    columnas: ['id', 'nombre', 'descripcion', 'actualizado_en'],
    puede: {
      crear: false,
      editar: false,
      eliminar: false,
      verBitacora: false,
      gestionarUsuarios: false,
    },
  },
};

// Un rol desconocido (o alterado a mano) recibe los permisos más bajos
export function obtenerRol(rol) {
  const clave = Object.hasOwn(ROLES, rol) ? rol : 'lectura';
  return { clave, ...ROLES[clave] };
}
