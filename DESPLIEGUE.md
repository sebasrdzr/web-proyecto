# Montar el proyecto en la VM

Pasos para la máquina virtual con Ubuntu Server, que ya tiene Docker y Tailscale. Todo se hace por SSH.

La base de datos ya existía: es el contenedor `proyecto_postgres`, con la base `proyecto_db`, y lo levanta el `compose.yaml` de la carpeta `servidor-proyecto`. Este proyecto no la crea ni la detiene. Solo le agrega sus tablas y conecta el back a la red de Docker de ese contenedor.

```
Navegador ──► página en Vercel ──► https://NOMBRE.TAILNET.ts.net/api
                                              │  Tailscale Funnel (HTTPS)
VM, en Docker ────────────────────────────────▼──────────────────────
  web-proyecto:       nginx (127.0.0.1:8080) ──► back (Node.js)
                                                    │  red servidor-proyecto_proyecto_network
  servidor-proyecto:                        proyecto_postgres ◄── TablePlus (por Tailscale)
```

La computadora donde corre la VM tiene que estar prendida para que la página de Vercel funcione.

**No ejecuten `docker compose down` en la carpeta `servidor-proyecto`:** apagaría la base de datos.

## 1. Bajar el código

```bash
git clone https://github.com/sebasrdzr/web-proyecto.git
cd web-proyecto
```

Si el repositorio es privado, la VM necesita acceso a GitHub (por ejemplo, con `gh auth login`).

## 2. Configurar el back

```bash
cp backend/.env.example backend/.env
chmod 600 backend/.env      # solo tu usuario puede leerlo
openssl rand -hex 32        # copia el resultado para DB_PASSWORD
openssl rand -hex 32        # copia otro para JWT_SECRETO
nano backend/.env
```

En `backend/.env` cambia:

- `DB_PASSWORD` y `JWT_SECRETO`: los valores que acabas de generar.
- `ORIGENES_PERMITIDOS`: la dirección de su página en Vercel, por ejemplo `https://web-proyecto.vercel.app`.

No muestren este archivo en pantalla ni en capturas, y no ejecuten `docker compose config`, porque imprime todos los secretos.

## 3. Respaldar la base de datos

Antes de cambiar algo en `proyecto_db`:

```bash
docker exec proyecto_postgres pg_dump -U postgres -d proyecto_db -Fc > ~/proyecto_db_$(date +%F).dump
```

## 4. Crear las tablas y el usuario del back

```bash
docker exec -i proyecto_postgres psql -U postgres -d proyecto_db -v ON_ERROR_STOP=1 < backend/sql/01-esquema.sql

DB_PASSWORD=$(grep '^DB_PASSWORD=' backend/.env | cut -d= -f2-)
docker exec -i proyecto_postgres psql -U postgres -d proyecto_db -v ON_ERROR_STOP=1 \
  -v app_password="$DB_PASSWORD" < backend/sql/usuario-app.psql
unset DB_PASSWORD
```

- **El primer comando** crea las tablas `usuarios`, `items`, `bitacora` y `tokens_revocados` en el esquema `public`. No toca el esquema `app` ni los usuarios de PostgreSQL que ya existían.
- **El segundo** crea `app_proyecto`, el usuario de base de datos que usa el back. Puede conectarse, leer y escribir registros, pero no borrar tablas ni editar o borrar la bitácora.

## 5. Levantar los contenedores

```bash
docker compose up -d --build
docker compose ps
curl http://localhost:8080/api/salud      # debe responder {"ok":true}
```

Si `/api/salud` responde un error, revisa `docker compose logs --tail=40 backend`:

| El log dice | Qué hacer |
|---|---|
| `password authentication failed` | La contraseña de `backend/.env` no es la de `app_proyecto`. Repite el segundo comando del paso 4 y luego `docker compose up -d --force-recreate backend` |
| `permission denied for database` | Repite el segundo comando del paso 4 (da el permiso `CONNECT`) |
| `network servidor-proyecto_proyecto_network not found` | El proyecto `servidor-proyecto` no está levantado |

Cada vez que cambies `backend/.env`, usa `docker compose up -d --force-recreate backend`. `docker compose restart` no vuelve a leer el archivo.

## 6. Crear los usuarios de la aplicación

```bash
docker compose exec backend node scripts/crear-usuario.js admin admin
docker compose exec backend node scripts/crear-usuario.js maria usuario
```

- Los roles son `admin`, `editor`, `usuario` y `lectura` (qué puede hacer cada uno está en el README).
- La contraseña se pide dos veces, no se muestra al escribirla y debe tener de 8 a 64 caracteres.
- Después, el admin también puede crear y administrar cuentas desde la API (`/api/usuarios`).
- Si el usuario ya existe, el comando le cambia la contraseña y el rol, lo desbloquea, lo reactiva y cierra sus sesiones abiertas. Sirve para recuperar al admin.

Estos usuarios son los de la página y la app móvil. No tienen nada que ver con los usuarios de PostgreSQL (`juan`, `dba_user`, etc.), que sirven para entrar a la base de datos con TablePlus.

## 7. Publicar con Tailscale Funnel

```bash
sudo tailscale funnel --bg 8080
tailscale funnel status      # muestra la dirección https://NOMBRE.TAILNET.ts.net
```

- La primera vez puede pedir que habiliten Funnel en la consola de Tailscale; el comando muestra el enlace.
- Desde cualquier red, `https://NOMBRE.TAILNET.ts.net/api/salud` debe responder `{"ok":true}`.
- El equipo también entra por esa dirección, que va con HTTPS, y no por `http://IP:8080`.

## 8. Conectar Vercel

1. En Vercel, en Settings > Environment Variables, agrega `VITE_API_URL` como tipo **Config**, con el valor `https://NOMBRE.TAILNET.ts.net/api`. No es un secreto: el navegador la ve de todos modos.
2. En Deployments, vuelve a desplegar.
3. Entra a la página de Vercel con `admin`. En la bitácora, la IP de tu inicio de sesión debe ser tu IP pública (la que muestra https://ifconfig.me). Si aparece una que empieza con `172.`, el back no está recibiendo la IP real: revisen `CONFIAR_EN_PROXY` en `docker-compose.yml`, que debe ser el número de intermediarios entre el navegador y el back (Funnel y nginx = 2).

## 9. Firewall

Docker se salta `ufw`. Lo que limita quién llega a un contenedor es la IP que aparece en `ports:`.

- nginx solo escucha en `127.0.0.1`.
- `proyecto_postgres` solo escucha en IPs específicas, no en todas.

`ufw` protege lo demás, como SSH. **Ejecuta la regla `allow` antes de `ufw enable`**, o podrías perder la conexión SSH:

```bash
sudo ufw allow in on tailscale0      # SSH, TablePlus y todo lo que llega por Tailscale
sudo ufw default deny incoming
sudo ufw enable
sudo ufw status verbose
```

## Actualizar después

```bash
cd web-proyecto
git pull
docker compose up -d --build
```

Si el `pull` trajo cambios en `backend/sql/`, antes del `docker compose up` repite los dos comandos del paso 4. Se pueden volver a ejecutar sin perder datos.

## Cambiar los secretos del back

Si `backend/.env` o la salida de `docker compose config` quedaron a la vista de alguien:

1. Genera valores nuevos con `openssl rand -hex 32` y ponlos en `JWT_SECRETO` y `DB_PASSWORD` de `backend/.env`.
2. Repite el segundo comando del paso 4, para darle a `app_proyecto` la contraseña nueva.
3. `docker compose up -d --force-recreate backend`

Al cambiar `JWT_SECRETO` se cierran todas las sesiones abiertas.

## Comandos útiles

```bash
docker compose logs -f backend                                        # ver lo que pasa en el back
docker compose restart                                                # reiniciar los contenedores
docker exec -it proyecto_postgres psql -U postgres -d proyecto_db     # entrar a la base de datos (\q para salir)
docker exec proyecto_postgres psql -U postgres -d proyecto_db -c "SELECT fecha, usuario, accion, ip FROM bitacora ORDER BY fecha DESC LIMIT 20;"
```
