-- Tablas del proyecto. Se ejecuta una sola vez, con un usuario administrador de PostgreSQL
-- (no con app_proyecto). En la VM, desde la carpeta del proyecto:
--   docker exec -i proyecto_postgres psql -U postgres -d proyecto_db -v ON_ERROR_STOP=1 < backend/sql/01-esquema.sql
-- También se puede pegar y ejecutar en TablePlus.

CREATE TABLE IF NOT EXISTS usuarios (
  id                SERIAL PRIMARY KEY,
  usuario           VARCHAR(30)  NOT NULL UNIQUE,
  password_hash     TEXT         NOT NULL,              -- bcrypt; la contraseña nunca se guarda tal cual
  rol               VARCHAR(20)  NOT NULL CHECK (rol IN ('admin', 'usuario')),
  intentos_fallidos INTEGER      NOT NULL DEFAULT 0,    -- se reinicia al entrar bien
  bloqueado_hasta   TIMESTAMPTZ,                        -- con fecha futura, la cuenta no puede entrar
  creado_en         TIMESTAMPTZ  NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS items (
  id             SERIAL PRIMARY KEY,
  nombre         VARCHAR(100) NOT NULL,
  descripcion    VARCHAR(255) NOT NULL,
  creado_por     INTEGER      REFERENCES usuarios (id) ON DELETE SET NULL,
  actualizado_en TIMESTAMPTZ  NOT NULL DEFAULT now()
);

-- Bitácora de auditoría: qué hizo cada usuario, cuándo y desde qué IP
CREATE TABLE IF NOT EXISTS bitacora (
  id      BIGSERIAL PRIMARY KEY,
  fecha   TIMESTAMPTZ NOT NULL DEFAULT now(),
  usuario VARCHAR(30) NOT NULL,
  accion  TEXT        NOT NULL,
  ip      VARCHAR(45)
);

CREATE INDEX IF NOT EXISTS bitacora_fecha_idx ON bitacora (fecha DESC);

-- Tokens de sesiones cerradas: siguen siendo válidos por fecha, pero el back los rechaza
CREATE TABLE IF NOT EXISTS tokens_revocados (
  jti       UUID        PRIMARY KEY,
  expira_en TIMESTAMPTZ NOT NULL
);
