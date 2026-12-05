
export const ROLES_VALIDOS = ['admin', 'editor', 'usuario', 'lectura'];

export const PERMISOS = {
  admin: {
    crear: true,
    editar: true,
    eliminar: true,
    verBitacora: true,
    gestionarUsuarios: true,
  },

  editor: {
    crear: true,
    editar: true,
    eliminar: false,
    verBitacora: false,
    gestionarUsuarios: false,
  },

  usuario: {
    crear: true,
    editar: false,
    eliminar: false,
    verBitacora: false,
    gestionarUsuarios: false,
  },

  lectura: {
    crear: false,
    editar: false,
    eliminar: false,
    verBitacora: false,
    gestionarUsuarios: false,
  },
};

export const CAMPOS_POR_ROL = {
  admin: [
    'id',
    'nombre',
    'descripcion',
    'creado_por',
    'actualizado_en',
  ],

  editor: [
    'id',
    'nombre',
    'descripcion',
    'creado_por',
    'actualizado_en',
  ],

  usuario: [
    'id',
    'nombre',
    'descripcion',
    'actualizado_en',
  ],

  lectura: [
    'id',
    'nombre',
    'descripcion',
    'actualizado_en',
  ],
};

export function soloCampos(registro, campos) {
  return Object.fromEntries(
    campos.map((campo) => [campo, registro[campo]])
  );
}
