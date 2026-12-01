// Qué puede hacer cada rol. Debe coincidir con src/roles.js del front: allá solo se
// esconden botones, aquí es donde de verdad se permite o se rechaza (403).
export const PERMISOS = {
  admin: { crear: true, editar: true, eliminar: true, verBitacora: true },
  usuario: { crear: false, editar: false, eliminar: false, verBitacora: false },
};

// Campos de cada registro que recibe cada rol en GET /api/items
export const CAMPOS_POR_ROL = {
  admin: ['id', 'nombre', 'descripcion', 'creado_por', 'actualizado_en'],
  usuario: ['id', 'nombre', 'descripcion', 'actualizado_en'],
};

export function soloCampos(registro, campos) {
  return Object.fromEntries(campos.map((campo) => [campo, registro[campo]]));
}
