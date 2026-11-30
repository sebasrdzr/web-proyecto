import axios from 'axios';
import { leerSesion, borrarSesion } from '../auth/sesion';

if (!import.meta.env.VITE_API_URL) {
  console.error('Falta VITE_API_URL: copia .env.example como .env, o defínela en Vercel.');
}

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL,
});

// Adjunta el token en todas las peticiones hacia el backend
api.interceptors.request.use((config) => {
  const { token } = leerSesion();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Si el servidor responde 401 (No autorizado), el token venció o no es válido:
// limpia la sesión y redirige al login. En el propio /login un 401 solo significa
// credenciales incorrectas, así que ahí no se recarga la página y Login muestra el error.
api.interceptors.response.use(
  (response) => response,
  (error) => {
    const esLogin = error.config?.url === '/login';
    if (error.response?.status === 401 && !esLogin) {
      borrarSesion();
      window.location.href = '/login';
    }
    return Promise.reject(error);
  }
);

export default api;