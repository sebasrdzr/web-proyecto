# Backend

API del proyecto, hecha con Node.js, Express y PostgreSQL. La usan el front web y la app móvil, y sigue el contrato descrito en el [README principal](../README.md).

## En la VM

El back y nginx corren en Docker. El back se conecta al contenedor de PostgreSQL que ya existía en la VM (`proyecto_postgres`, base `proyecto_db`) por la red de Docker de ese contenedor. nginx también sirve una copia del front y reenvía `/api` al back. Los pasos están en [DESPLIEGUE.md](../DESPLIEGUE.md).

## Correr en desarrollo

La base de datos es el PostgreSQL de la VM, y desde tu computadora se llega a ella por Tailscale. Ojo: es la misma base de datos que usa la página publicada.

1. Copia `backend/.env.example` como `backend/.env`. En `DB_HOST` pon la IP de Tailscale de la VM, y en el resto los mismos datos que en la VM.
2. En `backend/`: `npm install` y luego `npm run dev`. La API queda en `http://localhost:3000/api`.
3. En la raíz: `npm run dev` para el front. Si el back simulado está corriendo, detenlo antes: usan el mismo puerto.

Los usuarios se crean con `npm run crear-usuario -- admin admin`. La contraseña se pide en la terminal y no se muestra.

## Estructura

| Archivo | Qué hace |
|---|---|
| `src/servidor.js` | Arranca la API y la cierra en orden cuando Docker la detiene |
| `src/app.js` | Seguridad global (helmet, CORS, límites por IP), rutas y manejo de errores |
| `src/auth.js` | Login con bloqueo, tokens JWT, cierre de sesión y permisos por rol |
| `src/items.js` | Alta, consulta, edición y borrado de registros |
| `src/usuarios.js` | Administración de cuentas (solo admin): alta, rol, activar o desactivar, contraseña y borrado |
| `src/bitacora.js` | Bitácora de auditoría |
| `src/db.js` | Conexión a PostgreSQL; todas las consultas van con parámetros |
| `src/permisos.js` | Qué puede hacer cada rol (debe coincidir con `src/roles.js` del front) |
| `src/validacion.js` | Lista blanca de caracteres (la misma que el front) |
| `sql/01-esquema.sql` | Tablas (se puede volver a ejecutar: actualiza las de versiones anteriores) |
| `sql/usuario-app.psql` | Usuario de base de datos del back, con permisos mínimos |
| `scripts/crear-usuario.js` | Alta de usuarios con la contraseña hasheada; también recupera al admin si lo bloquean o desactivan |

## Cómo cubre los requisitos

| Requisito | Cómo |
|---|---|
| Contraseñas hasheadas | bcrypt con costo 12; en la tabla solo queda el hash |
| Tipo de sesión | Tokens JWT firmados con `JWT_SECRETO` que vencen en 1 hora. Al cerrar sesión, el token queda revocado aunque no haya vencido. Si el admin cambia el rol, la contraseña o desactiva la cuenta, todas sus sesiones dejan de servir (`token_version`) |
| Inyección SQL | Todas las consultas son parametrizadas (`$1`, `$2`…), más la misma lista blanca del front. Los errores de la base de datos nunca se mandan al cliente |
| Bloqueo por intentos | 5 intentos fallidos bloquean la cuenta 15 minutos (se guarda en la tabla `usuarios`), más un límite de 20 intentos de login por IP cada 15 minutos |
| Permisos distintos | Cuatro roles (admin, editor, usuario y lectura). Cada ruta revisa el rol, que se lee de la base de datos y no del token. Sin permiso responde `403` y lo anota en la bitácora |
| Auditoría | Tabla `bitacora` con usuario, acción, IP y fecha: inicios y cierres de sesión, intentos fallidos, bloqueos, cambios y accesos sin permiso |
| Base de datos segura | El back se conecta con `app_proyecto`, que no puede borrar tablas, crear roles de PostgreSQL ni editar o borrar la bitácora |

## Probar la seguridad (para la demo)

Estos comandos son para la terminal de WSL o Git Bash. Usan la API corriendo en tu computadora (`localhost:3000`); en la VM, cambia la dirección por `http://localhost:8080/api`.

```bash
# Inyección SQL en la contraseña: responde 401, la consulta parametrizada no la ejecuta
curl -i -X POST http://localhost:3000/api/login -H "Content-Type: application/json" \
  -d "{\"usuario\":\"admin\",\"password\":\"' OR '1'='1\"}"

# Inyección SQL en un registro (con un token de admin): responde 400 "Entrada bloqueada"
curl -i -X POST http://localhost:3000/api/items -H "Content-Type: application/json" \
  -H "Authorization: Bearer EL_TOKEN" -d '{"nombre":"x; DROP TABLE items","descripcion":"prueba"}'
```

En la base de datos, desde TablePlus o en la VM con `docker exec -it proyecto_postgres psql -U postgres -d proyecto_db`:

```sql
-- Últimos movimientos
SELECT fecha, usuario, accion, ip FROM bitacora ORDER BY fecha DESC LIMIT 20;

-- Contraseñas: solo se ve el hash
SELECT usuario, password_hash FROM usuarios;

-- Desbloquear una cuenta antes de tiempo
UPDATE usuarios SET bloqueado_hasta = NULL, intentos_fallidos = 0 WHERE usuario = 'maria';
```

## Acceso remoto a la base de datos

TablePlus se conecta a PostgreSQL por la red de Tailscale. El tráfico va cifrado y solo llegan las computadoras agregadas a su red de Tailscale. Para que siga así:

- El contenedor `proyecto_postgres` publica el puerto 5432 solo en IPs específicas, entre ellas la de Tailscale, y no en todas las redes de la VM. Docker se salta el firewall, así que esa lista es la que decide quién llega.
- El back no usa esas IPs: llega a la base de datos por la red interna de Docker.
- Cada persona entra con su propio usuario de PostgreSQL, y a `PUBLIC` se le quitó el permiso de conectarse a `proyecto_db`. El back usa `app_proyecto`, con permisos mínimos.

## Pendiente

- SSH con llaves (sin contraseña) y fail2ban en la VM.
- Si el profe quiere ver el SSL configurado por ustedes: generar el certificado con `tailscale cert` y usarlo en nginx (hoy lo pone Funnel).
- Manifiestos de Kubernetes.
