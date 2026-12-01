# Montar el proyecto en la VM

Pasos para la máquina virtual con Ubuntu Server, que ya tiene Docker, Tailscale y PostgreSQL instalados. Todo se hace por SSH desde la computadora 1.

```
Navegador ──► página en Vercel ──► https://NOMBRE.TAILNET.ts.net/api
                                              │  Tailscale Funnel (HTTPS)
VM ───────────────────────────────────────────▼──────────────────────
  En Docker:    nginx (puerto 8080) ──► back (Node.js)
                                           │
  Instalado:                          PostgreSQL ◄── TablePlus (por Tailscale)
```

La computadora donde corre la VM tiene que estar prendida para que la página de Vercel funcione.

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
openssl rand -hex 24        # copia el resultado para DB_PASSWORD
openssl rand -hex 32        # copia el resultado para JWT_SECRETO
nano backend/.env
```

En `backend/.env` cambia:

- `DB_NOMBRE`: el nombre de su base de datos.
- `DB_PASSWORD` y `JWT_SECRETO`: los valores que acabas de generar.
- `ORIGENES_PERMITIDOS`: la dirección de su página en Vercel, por ejemplo `https://web-proyecto.vercel.app`.

## 3. Crear las tablas y el usuario del back

```bash
BD=nombre-de-tu-base-de-datos
DB_PASSWORD=$(grep '^DB_PASSWORD=' backend/.env | cut -d= -f2-)
sudo -u postgres psql -v ON_ERROR_STOP=1 -d "$BD" < backend/sql/01-esquema.sql
sudo -u postgres psql -v ON_ERROR_STOP=1 -d "$BD" -v app_password="$DB_PASSWORD" < backend/sql/usuario-app.psql
```

En TablePlus deben aparecer las tablas `usuarios`, `items`, `bitacora` y `tokens_revocados`. El usuario `app_proyecto` es el que usa el back: puede leer y escribir registros, pero no borrar tablas ni editar o borrar la bitácora.

## 4. Dejar que el back entre a PostgreSQL

El back corre en Docker, así que llega a PostgreSQL desde la red interna de Docker (`172.16.0.0/12`). Para ver dónde están los archivos de configuración:

```bash
sudo -u postgres psql -c 'SHOW config_file' -c 'SHOW hba_file'
```

1. En `postgresql.conf`, deja `listen_addresses = '*'`. Quién puede entrar lo controlan `pg_hba.conf` y el firewall.
2. Al final de `pg_hba.conf`, agrega:

   ```
   # El back en Docker, solo con su usuario restringido
   host    nombre-de-tu-base-de-datos    app_proyecto    172.16.0.0/12    scram-sha-256
   ```

3. Revisa la línea que usa TablePlus: debe aceptar solo la red de Tailscale (`100.64.0.0/10`), no `0.0.0.0/0`:

   ```
   host    all    all    100.64.0.0/10    scram-sha-256
   ```

4. Reinicia PostgreSQL: `sudo systemctl restart postgresql`.

## 5. Firewall

Que solo se pueda entrar por Tailscale, y a PostgreSQL desde Docker. **Ejecuta las reglas `allow` antes de `ufw enable`**, o podrías perder la conexión SSH:

```bash
sudo ufw allow in on tailscale0                       # SSH, TablePlus y todo lo que llega por Tailscale
sudo ufw allow from 172.16.0.0/12 to any port 5432    # el back en Docker hacia PostgreSQL
sudo ufw default deny incoming
sudo ufw enable
sudo ufw status verbose
```

## 6. Levantar los contenedores

```bash
docker compose up -d --build
docker compose ps
curl http://localhost:8080/api/salud      # debe responder {"ok":true}
```

- Si `docker` pide permisos: `sudo usermod -aG docker $USER`, sal de SSH y vuelve a entrar.
- Si `/api/salud` falla, revisa `docker compose logs backend`. Si dice `no pg_hba.conf entry for host "192.168..."`, agrega esa red en `pg_hba.conf` como en el paso 4.

## 7. Crear los usuarios de la aplicación

La contraseña se pide en la terminal y no se muestra:

```bash
docker compose exec backend npm run crear-usuario -- admin admin
docker compose exec backend npm run crear-usuario -- maria usuario
```

## 8. Publicar con Tailscale Funnel

```bash
sudo tailscale funnel --bg 8080
tailscale funnel status      # muestra la dirección https://NOMBRE.TAILNET.ts.net
```

La primera vez puede pedir que habilites Funnel en la consola de Tailscale; el comando muestra el enlace. Desde cualquier red, `https://NOMBRE.TAILNET.ts.net/api/salud` debe responder `{"ok":true}`.

## 9. Conectar Vercel

1. En Vercel, en Settings > Environment Variables, define `VITE_API_URL` con `https://NOMBRE.TAILNET.ts.net/api`.
2. En Deployments, vuelve a desplegar.
3. Entra a la página de Vercel con `admin`. En la bitácora, la IP de tu inicio de sesión debe ser tu IP pública. Si aparece una que empieza con `172.`, cambia `CONFIAR_EN_PROXY` a `1` en `docker-compose.yml` y ejecuta `docker compose up -d`.

## Actualizar después

```bash
cd web-proyecto
git pull
docker compose up -d --build
```

## Comandos útiles

```bash
docker compose logs -f backend          # ver lo que pasa en el back
docker compose restart                  # reiniciar los contenedores
sudo -u postgres psql -d "$BD" -c "SELECT fecha, usuario, accion, ip FROM bitacora ORDER BY fecha DESC LIMIT 20;"
```
