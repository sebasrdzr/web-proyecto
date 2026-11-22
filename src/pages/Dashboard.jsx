import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../api/axios';

export default function Dashboard() {
  const [items, setItems] = useState([]);
  const [logs, setLogs] = useState([]);
  const [nombre, setNombre] = useState('');
  const [descripcion, setDescripcion] = useState('');
  const [editandoId, setEditandoId] = useState(null);
  const [alerta, setAlerta] = useState('');
  
  const rol = localStorage.getItem('rol');
  const navigate = useNavigate();

  // Validación preventiva en Frontend contra caracteres típicos de SQL Injection
  const esTextoSeguro = (texto) => {
    const patronSQLi = /('|"|;|--|\b(SELECT|DROP|DELETE|INSERT|UPDATE|UNION)\b)/i;
    return !patronSQLi.test(texto);
  };

  const cargarDatos = async () => {
    try {
      const resItems = await api.get('/items');
      setItems(resItems.data);

      // Solo los administradores consultan la bitácora de auditoría
      if (rol === 'admin') {
        const resLogs = await api.get('/logs');
        setLogs(resLogs.data);
      }
    } catch (err) {
      console.error('Error al sincronizar datos:', err);
    }
  };

  useEffect(() => {
    cargarDatos();
    // Refresca cada 5 segundos para reflejar cambios realizados desde la app móvil
    const intervalo = setInterval(cargarDatos, 5000);
    return () => clearInterval(intervalo);
  }, []);

  const handleGuardar = async (e) => {
    e.preventDefault();
    setAlerta('');

    if (!esTextoSeguro(nombre) || !esTextoSeguro(descripcion)) {
      setAlerta('Entrada bloqueada: se detectaron caracteres o comandos no permitidos.');
      return;
    }

    try {
      if (editandoId) {
        await api.put(`/items/${editandoId}`, { nombre, descripcion });
        setEditandoId(null);
      } else {
        await api.post('/items', { nombre, descripcion });
      }
      setNombre('');
      setDescripcion('');
      cargarDatos();
    } catch (err) {
      setAlerta('Error al guardar el registro en el servidor.');
    }
  };

  const handleEliminar = async (id) => {
    try {
      await api.delete(`/items/${id}`);
      cargarDatos();
    } catch (err) {
      setAlerta('No tienes permisos o hubo un error al eliminar.');
    }
  };

  const prepararEdicion = (item) => {
    setEditandoId(item.id);
    setNombre(item.nombre);
    setDescripcion(item.descripcion);
  };

  const cerrarSesion = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('rol');
    navigate('/login');
  };

  return (
    <div style={{ maxWidth: '800px', margin: '30px auto', fontFamily: 'sans-serif' }}>
      <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <h2>Panel de Control (Rol: {rol})</h2>
        <button onClick={cerrarSesion}>Cerrar Sesión</button>
      </header>

      {alerta && <p style={{ color: 'red', background: '#ffe6e6', padding: '10px' }}>{alerta}</p>}

      {/* Formulario de Creación / Edición */}
      <form onSubmit={handleGuardar} style={{ display: 'flex', gap: '10px', margin: '20px 0' }}>
        <input
          type="text"
          placeholder="Nombre del registro"
          value={nombre}
          onChange={(e) => setNombre(e.target.value)}
          required
        />
        <input
          type="text"
          placeholder="Descripción"
          value={descripcion}
          onChange={(e) => setDescripcion(e.target.value)}
          required
        />
        <button type="submit">{editandoId ? 'Actualizar' : 'Crear'}</button>
        {editandoId && (
          <button type="button" onClick={() => { setEditandoId(null); setNombre(''); setDescripcion(''); }}>
            Cancelar
          </button>
        )}
      </form>

      {/* Tabla sincronizada con Base de Datos y App Móvil */}
      <table border="1" cellPadding="8" style={{ width: '100%', borderCollapse: 'collapse' }}>
        <thead>
          <tr>
            <th>ID</th>
            <th>Nombre</th>
            <th>Descripción</th>
            <th>Acciones</th>
          </tr>
        </thead>
        <tbody>
          {items.map((item) => (
            <tr key={item.id}>
              <td>{item.id}</td>
              <td>{item.nombre}</td>
              <td>{item.descripcion}</td>
              <td>
                <button onClick={() => prepararEdicion(item)}>Editar</button>{' '}
                <button onClick={() => handleEliminar(item.id)}>Eliminar</button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      {/* Sección Restringida: Solo visible para rol 'admin' */}
      {rol === 'admin' && (
        <section style={{ marginTop: '40px', padding: '15px', border: '1px solid #ccc' }}>
          <h3>Zona Confidencial y Auditoría de Logs (Solo Admin)</h3>
          <p>Documentos compartidos del servidor: <strong>/srv/compartido/confidencial/</strong></p>
          <ul>
            {logs.map((log, index) => (
              <li key={index}>
                [{log.fecha}] Usuario: <strong>{log.usuario}</strong> — Acción: {log.accion}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}