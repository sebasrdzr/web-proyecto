import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../api/axios';
import { guardarSesion } from '../auth/sesion';
import { validarUsuario, MAX_USUARIO, MAX_PASSWORD } from '../utils/validacion';

export default function Login() {
  const [usuario, setUsuario] = useState('');
  const [password, setPassword] = useState('');
  const [verPassword, setVerPassword] = useState(false);
  const [error, setError] = useState('');
  const [cargando, setCargando] = useState(false);
  const navigate = useNavigate();

  const handleLogin = async (e) => {
    e.preventDefault();
    setError('');

    // Primera capa contra inyección SQL. La contraseña no se filtra a propósito:
    // puede llevar cualquier símbolo y nunca entra a una consulta; el back solo la compara con bcrypt.
    const usuarioLimpio = usuario.trim();
    const errorUsuario = validarUsuario(usuarioLimpio);
    if (errorUsuario) {
      setError(errorUsuario);
      return;
    }

    setCargando(true);

    try {
      const res = await api.post('/login', { usuario: usuarioLimpio, password });

      // Guardamos el token de sesión, el rol y el nombre de usuario
      guardarSesion({ token: res.data.token, rol: res.data.rol, usuario: usuarioLimpio });

      navigate('/dashboard');
    } catch (err) {
      if (err.response?.status === 429) {
        setError('Demasiados intentos fallidos. Tu acceso ha sido bloqueado temporalmente.');
      } else {
        setError(err.response?.data?.mensaje || 'Credenciales incorrectas o error de conexión.');
      }
      setCargando(false);
    }
  };

  return (
    <>
      <style>{css}</style>

      <main className="login">
        <section className="login-card">
          <h1 className="login-title">Iniciar sesión</h1>
          <p className="login-subtitle">Ingresa tu usuario y contraseña para continuar.</p>

          {error && (
            <div className="login-error" role="alert">
              {error}
            </div>
          )}

          <form onSubmit={handleLogin} className="login-form">
            <div className="login-field">
              <label htmlFor="usuario">Usuario</label>
              <input
                id="usuario"
                type="text"
                autoComplete="username"
                autoFocus
                maxLength={MAX_USUARIO}
                value={usuario}
                onChange={(e) => setUsuario(e.target.value)}
                required
              />
            </div>

            <div className="login-field">
              <label htmlFor="password">Contraseña</label>
              <div className="login-password">
                <input
                  id="password"
                  type={verPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  maxLength={MAX_PASSWORD}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
                <button
                  type="button"
                  className="login-toggle"
                  onClick={() => setVerPassword((v) => !v)}
                  aria-label={verPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                  aria-pressed={verPassword}
                >
                  {verPassword ? <IconoOcultar /> : <IconoVer />}
                </button>
              </div>
            </div>

            <button type="submit" className="login-submit" disabled={cargando}>
              {cargando ? 'Entrando…' : 'Entrar'}
            </button>
          </form>
        </section>
      </main>
    </>
  );
}

function IconoVer() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}

function IconoOcultar() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M17.9 17.9A10.4 10.4 0 0 1 12 19c-6.5 0-10-7-10-7a17.6 17.6 0 0 1 4.1-5.1" />
      <path d="M9.9 5.2A9.7 9.7 0 0 1 12 5c6.5 0 10 7 10 7a17.7 17.7 0 0 1-2.2 3.2" />
      <path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" />
      <path d="m2 2 20 20" />
    </svg>
  );
}

const css = `
/* La paleta (--acento, --superficie, etc.) y la fuente vienen de src/index.css */
.login {
  display: flex;
  justify-content: center;
  align-items: flex-start;
  width: 100%;
  padding: clamp(24px, 8vh, 80px) clamp(16px, 5vw, 48px);
  font-family: 'Schibsted Grotesk', system-ui, -apple-system, 'Segoe UI', sans-serif;
  color: var(--texto);
  -webkit-text-size-adjust: 100%;
}

.login *,
.login *::before,
.login *::after { box-sizing: border-box; }

.login-card {
  width: 100%;
  max-width: 420px;
  text-align: center;
  padding: clamp(24px, 6vw, 40px);
  border: 1px solid var(--borde);
  border-top: 3px solid var(--acento);
  border-radius: 16px;
  background: var(--superficie);
  box-shadow: 0 20px 50px rgba(0, 0, 0, 0.45);
}

.login-title {
  margin: 0 0 8px;
  font-size: clamp(1.5rem, 5vw, 1.875rem);
  font-weight: 700;
  letter-spacing: -0.02em;
  line-height: 1.15;
}

.login-subtitle {
  margin: 0 0 clamp(20px, 5vw, 28px);
  color: var(--texto-suave);
  font-size: 0.9375rem;
  line-height: 1.5;
}

.login-error {
  margin-bottom: 20px;
  padding: 12px 14px;
  border-left: 4px solid var(--error-borde);
  border-radius: 6px;
  background: var(--error-fondo);
  color: var(--error);
  font-size: 0.9375rem;
  line-height: 1.45;
  overflow-wrap: anywhere;
}

.login-form {
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.login-field {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.login-field label {
  font-size: 0.9375rem;
  font-weight: 600;
}

.login-field input {
  width: 100%;
  min-height: 48px;
  padding: 0 14px;
  border: 1.5px solid var(--borde);
  border-radius: 10px;
  background: var(--campo);
  color: var(--texto);
  font: inherit;
  font-size: 1rem; /* 16px: evita el zoom automático en iOS */
  transition: border-color 0.15s, box-shadow 0.15s;
}

.login-field input:hover { border-color: var(--borde-hover); }

.login-field input:focus {
  outline: none;
  border-color: var(--acento-hover);
  box-shadow: 0 0 0 4px rgba(86, 111, 255, 0.28);
}

/* Evita el fondo claro del autocompletado del navegador */
.login-field input:-webkit-autofill {
  -webkit-text-fill-color: var(--texto);
  box-shadow: 0 0 0 1000px var(--campo) inset;
  caret-color: var(--texto);
}

.login-password { position: relative; }
.login-password input { padding-right: 52px; }

.login-toggle {
  position: absolute;
  top: 50%;
  right: 4px;
  display: grid;
  place-items: center;
  width: 44px;
  height: 44px;
  transform: translateY(-50%);
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: var(--texto-suave);
  cursor: pointer;
}

.login-toggle:hover { color: var(--texto); background: #222838; }

.login-toggle:focus-visible {
  outline: 3px solid rgba(86, 111, 255, 0.6);
  outline-offset: 1px;
}

.login-submit {
  min-height: 50px;
  margin-top: 4px;
  border: 0;
  border-radius: 10px;
  background: var(--acento);
  color: #fff;
  font: inherit;
  font-size: 1rem;
  font-weight: 600;
  cursor: pointer;
  transition: background-color 0.15s, transform 0.05s;
}

.login-submit:hover:not(:disabled) { background: var(--acento-hover); }
.login-submit:active:not(:disabled) { transform: translateY(1px); }

.login-submit:focus-visible {
  outline: 3px solid rgba(86, 111, 255, 0.6);
  outline-offset: 2px;
}

.login-submit:disabled {
  opacity: 0.65;
  cursor: wait;
}

/* Pantallas muy pequeñas */
@media (max-width: 360px) {
  .login-card { border-radius: 12px; }
}

@media (prefers-reduced-motion: reduce) {
  .login * { transition: none !important; }
}
`;
