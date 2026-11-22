import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../api/axios';

export default function Login() {
  const [usuario, setUsuario] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const navigate = useNavigate();

  const handleLogin = async (e) => {
    e.preventDefault();
    setError('');

    try {
      const res = await api.post('/login', { usuario, password });
      
      // Guardamos el token de sesión y el rol del usuario
      localStorage.setItem('token', res.data.token);
      localStorage.setItem('rol', res.data.rol);
      
      navigate('/dashboard');
    } catch (err) {
      if (err.response?.status === 429) {
        setError('Demasiados intentos fallidos. Tu acceso ha sido bloqueado temporalmente.');
      } else {
        setError(err.response?.data?.mensaje || 'Credenciales incorrectas o error de conexión.');
      }
    }
  };

  return (
    <div style={{ maxWidth: '400px', margin: '80px auto', fontFamily: 'sans-serif' }}>
      <h2>Iniciar Sesión</h2>
      {error && <p style={{ color: 'red', background: '#ffe6e6', padding: '10px' }}>{error}</p>}
      
      <form onSubmit={handleLogin} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
        <input
          type="text"
          placeholder="Usuario"
          value={usuario}
          onChange={(e) => setUsuario(e.target.value)}
          required
        />
        <input
          type="password"
          placeholder="Contraseña"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
        />
        <button type="submit">Entrar</button>
      </form>
    </div>
  );
}