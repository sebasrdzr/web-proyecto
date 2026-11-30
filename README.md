# web-proyecto

Front web del proyecto, hecho con React y Vite. Se conecta a un back propio por HTTPS; la app móvil debe usar ese mismo back.

## Correr en local

1. `npm install`
2. Copia `.env.example` como `.env` y pon la URL de tu back en `VITE_API_URL` (por ejemplo `https://api.tudominio.com/api`).
3. `npm run dev`

Todo lo que empieza con `VITE_` queda dentro del JS que descarga el navegador. En `.env` nunca van contraseñas, la clave del JWT ni los datos de acceso a la base de datos.

## Back simulado (solo para desarrollo)

Mientras no exista el back real, `mock/back-simulado.mjs` responde en las mismas rutas y con el mismo formato que describe este README, con los datos en memoria.

1. En una terminal: `npm run mock`. Queda en `http://localhost:3000/api`, la misma URL de `.env.example`.
2. En otra terminal: `npm run dev`.

Usuarios de prueba (solo existen en el back simulado):

| Usuario | Contraseña | Rol |
|---|---|---|
| `admin` | `Admin123` | admin |
| `maria` | `Maria123` | usuario |

Simula el login con bloqueo (5 intentos fallidos bloquean la cuenta 1 minuto), los permisos y los campos según el rol, y la bitácora. No tiene base de datos (al detenerlo vuelven los datos de ejemplo), no hashea contraseñas, sus tokens son falsos y no usa HTTPS, así que no cumple ningún requisito del back.

Para quitarlo cuando exista el back real, borra la carpeta `mock/`, el script `mock` de `package.json` y esta sección.

## Despliegue en Vercel

En Vercel, en Settings > Environment Variables, define `VITE_API_URL` con la URL `https://` del back y vuelve a desplegar. Si la URL es `http`, el navegador bloquea las peticiones, porque la página se sirve por HTTPS.

`vercel.json` manda todas las rutas a `index.html`, para que `/login` y `/dashboard` funcionen al recargar.

## Lo que el front espera del back

Todas las rutas, menos `/login`, reciben el token en el encabezado `Authorization: Bearer <token>`.

| Método y ruta | Envía | Responde |
|---|---|---|
| `POST /login` | `{ usuario, password }` | `{ token, rol }`, con `rol` igual a `admin` o `usuario` |
| `GET /items` | — | lista de registros (abajo, qué campos van según el rol) |
| `POST /items` (solo admin) | `{ nombre, descripcion }` | cualquier 2xx |
| `PUT /items/:id` (solo admin) | `{ nombre, descripcion }` | cualquier 2xx |
| `DELETE /items/:id` (solo admin) | — | cualquier 2xx |
| `GET /logs` (solo admin) | — | `[{ fecha, usuario, accion }]`, del más reciente al más antiguo |

Campos de cada registro en `GET /items`:

- **admin:** `id`, `nombre`, `descripcion`, `creado_por`, `actualizado_en`
- **usuario:** `id`, `nombre`, `descripcion`, `actualizado_en`

El back debe mandarle a cada rol solo los campos que puede ver. Si los manda todos y el front solo esconde columnas, cualquiera los ve en las herramientas del navegador. Las fechas van en formato ISO, por ejemplo `2026-11-29T20:55:00Z`.

Códigos de error:

- `401` en `/login`: usuario o contraseña incorrectos. Si la respuesta trae `{ mensaje }`, el login muestra ese texto.
- `429` en `/login`: demasiados intentos fallidos. El login avisa que el acceso quedó bloqueado.
- `401` en cualquier otra ruta: el token venció o no es válido. El front cierra la sesión y manda al login.
- `403`: el token es válido pero el rol no tiene permiso. Usa `403` y no `401` para esto, porque con `401` el front cerraría la sesión.

## Roles y permisos

Hay un solo panel (`/dashboard`) que cambia según el rol. Lo que ve y puede hacer cada rol está en `src/roles.js`:

| | admin | usuario |
|---|---|---|
| Columnas | ID, nombre, descripción, creado por, actualizado | nombre, descripción, actualizado |
| Agregar y editar registros | Sí | No |
| Eliminar registros | Sí | No (pendiente de decidir) |
| Ver la bitácora de auditoría | Sí | No |

Para cambiar un permiso hay que editar `src/roles.js` y también la regla equivalente en el back. El front solo esconde botones y secciones; quien protege de verdad es el back, que debe sacar el rol del token y responder `403` cuando no hay permiso.

## Validación en el front

Antes de enviar datos, el front los valida con una lista de caracteres permitidos (`src/utils/validacion.js`):

- **Usuario:** de 3 a 30 caracteres; solo letras sin acento, números, `.`, `_` y `-`.
- **Nombre y descripción:** máximo 100 y 255 caracteres; solo letras (con acentos y ñ), números, espacios y `. , : ¿ ? ¡ ! ( ) - _ / @ $ %`.
- **Contraseña:** máximo 64 caracteres y sin filtro de símbolos. Nunca entra a una consulta: el back busca al usuario y compara la contraseña con bcrypt.

Las columnas de la base de datos deben aceptar esos largos, por ejemplo `VARCHAR(100)` y `VARCHAR(255)`.

Esta validación es solo la primera capa, porque cualquiera puede llamar a la API sin pasar por el navegador. El back tiene que usar consultas parametrizadas y guardar las contraseñas hasheadas con bcrypt.
