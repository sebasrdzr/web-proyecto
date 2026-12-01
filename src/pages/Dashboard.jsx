import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../api/axios';
import { leerSesion, borrarSesion } from '../auth/sesion';
import { COLUMNAS, obtenerRol } from '../roles';
import { validarTexto, MAX_NOMBRE, MAX_DESCRIPCION } from '../utils/validacion';

// Cada cuánto se vuelven a pedir los datos, para ver lo que cambie la app móvil
const INTERVALO_MS = 5000;

export default function Dashboard() {
  const { rol, usuario } = leerSesion();
  // Lo que ve y puede hacer cada rol se define en src/roles.js
  const perfil = obtenerRol(rol);
  const { puede } = perfil;
  const puedeVerBitacora = puede.verBitacora;
  const navigate = useNavigate();
  const nombreRef = useRef(null);

  const [items, setItems] = useState(null); // null hasta que llega la primera respuesta
  const [logs, setLogs] = useState([]);
  const [avisoBitacora, setAvisoBitacora] = useState('');
  const [ultimaSync, setUltimaSync] = useState(null);
  const [sinConexion, setSinConexion] = useState(false);
  const [recargas, setRecargas] = useState(0); // al cambiar, se piden los datos de inmediato

  const [nombre, setNombre] = useState('');
  const [descripcion, setDescripcion] = useState('');
  const [editandoId, setEditandoId] = useState(null);
  const [confirmandoId, setConfirmandoId] = useState(null);
  const [guardando, setGuardando] = useState(false);
  const [alerta, setAlerta] = useState('');

  useEffect(() => {
    // Evita guardar respuestas que llegan después de salir de la página
    // o de una recarga más nueva
    let activo = true;

    const cargarDatos = async () => {
      try {
        const { data } = await api.get('/items');
        if (!activo) return;
        setItems(Array.isArray(data) ? data : []);
        setUltimaSync(new Date());
        setSinConexion(false);
      } catch (err) {
        console.error('No se pudieron cargar los registros:', err);
        if (activo) setSinConexion(true);
      }

      // La bitácora solo se pide si el rol puede verla; el back también debe validarlo
      if (puedeVerBitacora) {
        try {
          const { data } = await api.get('/logs');
          if (!activo) return;
          setLogs(Array.isArray(data) ? data : []);
          setAvisoBitacora('');
        } catch (err) {
          console.error('No se pudo cargar la bitácora:', err);
          if (activo) {
            setAvisoBitacora(
              err.response?.status === 403
                ? 'Tu rol no tiene permiso para ver la bitácora.'
                : 'No se pudo cargar la bitácora.',
            );
          }
        }
      }
    };

    cargarDatos();
    const intervalo = setInterval(cargarDatos, INTERVALO_MS);
    return () => {
      activo = false;
      clearInterval(intervalo);
    };
  }, [puedeVerBitacora, recargas]);

  const recargar = () => setRecargas((n) => n + 1);

  // Al empezar a editar, lleva el cursor al formulario
  useEffect(() => {
    if (editandoId !== null) nombreRef.current?.focus();
  }, [editandoId]);

  const limpiarFormulario = () => {
    setEditandoId(null);
    setNombre('');
    setDescripcion('');
  };

  const handleGuardar = async (e) => {
    e.preventDefault();
    setAlerta('');

    // Primera capa contra inyección SQL (lista blanca en utils/validacion.js)
    const datos = { nombre: nombre.trim(), descripcion: descripcion.trim() };
    const errorValidacion =
      validarTexto(datos.nombre, 'Nombre', MAX_NOMBRE) ||
      validarTexto(datos.descripcion, 'Descripción', MAX_DESCRIPCION);
    if (errorValidacion) {
      setAlerta(errorValidacion);
      return;
    }

    setGuardando(true);
    try {
      if (editandoId !== null) {
        await api.put(`/items/${editandoId}`, datos);
      } else {
        await api.post('/items', datos);
      }
      limpiarFormulario();
      recargar();
    } catch (err) {
      setAlerta(mensajeDeError(err, 'No se pudo guardar el registro.'));
    } finally {
      setGuardando(false);
    }
  };

  const handleEliminar = async (id) => {
    setAlerta('');
    setConfirmandoId(null);
    try {
      await api.delete(`/items/${id}`);
      if (id === editandoId) limpiarFormulario();
      recargar();
    } catch (err) {
      setAlerta(mensajeDeError(err, 'No se pudo eliminar el registro.'));
    }
  };

  const prepararEdicion = (item) => {
    setAlerta('');
    setConfirmandoId(null);
    setEditandoId(item.id);
    setNombre(item.nombre ?? '');
    setDescripcion(item.descripcion ?? '');
  };

  const pedirConfirmacion = (id) => {
    setAlerta('');
    setConfirmandoId(id);
  };

  const cerrarSesion = async () => {
    // Avisa al back para que el token deje de servir; si no responde en 3 s, se cierra igual
    try {
      await api.post('/logout', null, { timeout: 3000 });
    } catch {
      // Sin conexión o token ya vencido: la sesión local se borra de todos modos
    }
    borrarSesion();
    navigate('/login');
  };

  const editando = editandoId !== null;
  const mostrarFormulario = puede.crear || (puede.editar && editando);
  const mostrarAcciones = puede.editar || puede.eliminar;
  const totalColumnas = perfil.columnas.length + (mostrarAcciones ? 1 : 0);

  let textoGuardar = editando ? 'Guardar cambios' : 'Agregar';
  if (guardando) textoGuardar = 'Guardando…';

  let mensajeTabla = '';
  if (items === null) {
    mensajeTabla = sinConexion ? 'No se pudieron cargar los registros.' : 'Cargando registros…';
  } else if (items.length === 0) {
    mensajeTabla = puede.crear
      ? 'Todavía no hay registros. Agrega el primero con el formulario.'
      : 'Todavía no hay registros.';
  }

  return (
    <>
      <style>{css}</style>

      <div className="panel">
        <header className="panel-barra">
          <div className="panel-marca">
            <img className="panel-logo" src="/logo.jpg" alt="" width="44" height="44" />
            <div className="panel-encabezado">
              <h1 className="panel-titulo">{perfil.titulo}</h1>
              <p className="panel-descripcion">{perfil.descripcion}</p>
            </div>
          </div>

          <div className="panel-sesion">
            <div className="panel-usuario">
              {usuario && <span className="panel-usuario-nombre">{usuario}</span>}
              <span className={`panel-rol panel-rol--${perfil.clave}`}>{perfil.nombre}</span>
            </div>
            <button type="button" className="panel-boton panel-boton--fantasma panel-boton--chico" onClick={cerrarSesion}>
              Cerrar sesión
            </button>
          </div>
        </header>

        <main className="panel-contenido">
          {alerta && (
            <div className="panel-alerta" role="alert">
              {alerta}
            </div>
          )}

          {mostrarFormulario && (
            <section className="panel-tarjeta" aria-labelledby="titulo-formulario">
              <h2 id="titulo-formulario" className="panel-tarjeta-titulo">
                {editando ? 'Editar registro' : 'Nuevo registro'}
              </h2>
              <form onSubmit={handleGuardar} className="panel-formulario">
                <div className="panel-campo">
                  <label htmlFor="nombre">Nombre</label>
                  <input
                    id="nombre"
                    ref={nombreRef}
                    type="text"
                    maxLength={MAX_NOMBRE}
                    value={nombre}
                    onChange={(e) => setNombre(e.target.value)}
                    required
                  />
                </div>
                <div className="panel-campo">
                  <label htmlFor="descripcion">Descripción</label>
                  <input
                    id="descripcion"
                    type="text"
                    maxLength={MAX_DESCRIPCION}
                    value={descripcion}
                    onChange={(e) => setDescripcion(e.target.value)}
                    required
                  />
                </div>
                <div className="panel-formulario-acciones">
                  <button type="submit" className="panel-boton panel-boton--primario" disabled={guardando}>
                    {textoGuardar}
                  </button>
                  {editando && (
                    <button type="button" className="panel-boton panel-boton--fantasma" onClick={limpiarFormulario}>
                      Cancelar
                    </button>
                  )}
                </div>
              </form>
            </section>
          )}

          <section className="panel-tarjeta panel-tarjeta--tabla" aria-labelledby="titulo-registros">
            <div className="panel-tarjeta-encabezado">
              <h2 id="titulo-registros" className="panel-tarjeta-titulo">
                Registros
                {items && <span className="panel-contador">{items.length}</span>}
              </h2>
              <EstadoSincronizacion ultimaSync={ultimaSync} sinConexion={sinConexion} />
            </div>

            <div className="panel-tabla-scroll">
              <table className="panel-tabla panel-tabla--apilable">
                <thead>
                  <tr>
                    {perfil.columnas.map((columna) => (
                      <th key={columna} scope="col">
                        {COLUMNAS[columna].titulo}
                      </th>
                    ))}
                    {mostrarAcciones && (
                      <th scope="col" className="panel-col-acciones">
                        Acciones
                      </th>
                    )}
                  </tr>
                </thead>
                <tbody>
                  {mensajeTabla ? (
                    <tr>
                      <td colSpan={totalColumnas} className="panel-vacio">
                        {mensajeTabla}
                      </td>
                    </tr>
                  ) : (
                    items.map((item) => (
                      <tr key={item.id} className={item.id === editandoId ? 'panel-fila--editando' : undefined}>
                        {perfil.columnas.map((columna) => (
                          <td key={columna} className={`panel-celda--${columna}`} data-etiqueta={COLUMNAS[columna].titulo}>
                            {formatearValor(item[columna], COLUMNAS[columna].tipo)}
                          </td>
                        ))}
                        {mostrarAcciones && (
                          <td className="panel-col-acciones">
                            {confirmandoId === item.id ? (
                              <div className="panel-acciones">
                                <span className="panel-confirmar">¿Seguro?</span>
                                <button
                                  type="button"
                                  className="panel-boton panel-boton--chico panel-boton--peligro-lleno"
                                  onClick={() => handleEliminar(item.id)}
                                >
                                  Sí, eliminar
                                </button>
                                <button
                                  type="button"
                                  className="panel-boton panel-boton--chico panel-boton--fantasma"
                                  onClick={() => setConfirmandoId(null)}
                                >
                                  No
                                </button>
                              </div>
                            ) : (
                              <div className="panel-acciones">
                                {puede.editar && (
                                  <button
                                    type="button"
                                    className="panel-boton panel-boton--chico panel-boton--fantasma"
                                    aria-label={`Editar ${item.nombre}`}
                                    onClick={() => prepararEdicion(item)}
                                  >
                                    Editar
                                  </button>
                                )}
                                {puede.eliminar && (
                                  <button
                                    type="button"
                                    className="panel-boton panel-boton--chico panel-boton--peligro"
                                    aria-label={`Eliminar ${item.nombre}`}
                                    onClick={() => pedirConfirmacion(item.id)}
                                  >
                                    Eliminar
                                  </button>
                                )}
                              </div>
                            )}
                          </td>
                        )}
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>

          {puede.verBitacora && (
            <section className="panel-tarjeta panel-tarjeta--tabla" aria-labelledby="titulo-bitacora">
              <div className="panel-tarjeta-encabezado">
                <h2 id="titulo-bitacora" className="panel-tarjeta-titulo">
                  Bitácora de auditoría
                  <span className="panel-contador">{logs.length}</span>
                </h2>
                <span className="panel-nota">Solo administradores</span>
              </div>

              <div className="panel-tabla-scroll panel-tabla-scroll--alta">
                <table className="panel-tabla panel-tabla--bitacora">
                  <thead>
                    <tr>
                      <th scope="col">Fecha</th>
                      <th scope="col">Usuario</th>
                      <th scope="col">Acción</th>
                    </tr>
                  </thead>
                  <tbody>
                    {logs.length === 0 ? (
                      <tr>
                        <td colSpan={3} className="panel-vacio">
                          {avisoBitacora || 'Todavía no hay movimientos registrados.'}
                        </td>
                      </tr>
                    ) : (
                      logs.map((log, index) => (
                        <tr key={log.id ?? index}>
                          <td className="panel-celda--fecha">{formatearFecha(log.fecha)}</td>
                          <td className="panel-celda--usuario">{log.usuario ?? '—'}</td>
                          <td>{log.accion ?? '—'}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </main>
      </div>
    </>
  );
}

function EstadoSincronizacion({ ultimaSync, sinConexion }) {
  if (sinConexion) {
    return (
      <span className="panel-sync panel-sync--error">
        <span className="panel-sync-punto" aria-hidden="true" />
        Sin conexión, reintentando…
      </span>
    );
  }

  if (!ultimaSync) {
    return (
      <span className="panel-sync">
        <span className="panel-sync-punto" aria-hidden="true" />
        Conectando…
      </span>
    );
  }

  const hora = ultimaSync.toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  return (
    <span className="panel-sync panel-sync--ok" title={`Se actualiza cada ${INTERVALO_MS / 1000} segundos`}>
      <span className="panel-sync-punto" aria-hidden="true" />
      Actualizado {hora}
    </span>
  );
}

function mensajeDeError(err, porDefecto) {
  if (err.response?.status === 403) return 'Tu rol no tiene permiso para hacer esto.';
  return err.response?.data?.mensaje || porDefecto;
}

function formatearValor(valor, tipo) {
  if (tipo === 'fecha') return formatearFecha(valor);
  return valor === null || valor === undefined || valor === '' ? '—' : String(valor);
}

function formatearFecha(valor) {
  if (!valor) return '—';
  const fecha = new Date(valor);
  if (Number.isNaN(fecha.getTime())) return String(valor);
  return fecha.toLocaleString('es', { dateStyle: 'short', timeStyle: 'short' });
}

const css = `
/* La paleta (--acento, --superficie, etc.) y la fuente vienen de src/index.css */
.panel { min-height: 100svh; }

/* Barra superior: lleva la misma línea de acento que la tarjeta del login */
.panel-barra {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 16px 24px;
  padding: 14px clamp(16px, 4vw, 32px);
  border-top: 3px solid var(--acento);
  border-bottom: 1px solid var(--borde);
  background: var(--superficie);
}

.panel-marca {
  display: flex;
  align-items: center;
  gap: 14px;
  min-width: 0;
}

.panel-logo {
  flex-shrink: 0;
  width: 44px;
  height: 44px;
  border: 1px solid var(--borde);
  border-radius: 12px;
  object-fit: cover;
}

.panel-encabezado { min-width: 0; }

.panel-titulo {
  margin: 0;
  font-size: clamp(1.125rem, 3vw, 1.375rem);
  font-weight: 700;
  letter-spacing: -0.02em;
  line-height: 1.2;
}

.panel-descripcion {
  margin: 2px 0 0;
  color: var(--texto-suave);
  font-size: 0.875rem;
  line-height: 1.4;
}

.panel-sesion {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px 16px;
}

.panel-usuario {
  display: flex;
  align-items: center;
  gap: 10px;
}

.panel-usuario-nombre {
  font-size: 0.9375rem;
  font-weight: 600;
}

.panel-rol {
  padding: 3px 10px;
  border: 1px solid var(--borde);
  border-radius: 999px;
  background: var(--superficie-alta);
  color: var(--texto-suave);
  font-size: 0.75rem;
  font-weight: 600;
  letter-spacing: 0.02em;
}

.panel-rol--admin {
  border-color: rgba(86, 111, 255, 0.5);
  background: rgba(61, 92, 240, 0.16);
  color: #c9d1ff;
}

.panel-contenido {
  display: flex;
  flex-direction: column;
  gap: 20px;
  width: 100%;
  max-width: 1120px;
  margin: 0 auto;
  padding: clamp(20px, 4vw, 32px) clamp(16px, 4vw, 32px) 48px;
}

.panel-alerta {
  padding: 12px 14px;
  border-left: 4px solid var(--error-borde);
  border-radius: 6px;
  background: var(--error-fondo);
  color: var(--error);
  font-size: 0.9375rem;
  line-height: 1.45;
  overflow-wrap: anywhere;
}

/* Tarjetas */
.panel-tarjeta {
  padding: clamp(18px, 3vw, 24px);
  border: 1px solid var(--borde);
  border-radius: 16px;
  background: var(--superficie);
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.3);
}

.panel-tarjeta--tabla {
  padding: 0;
  overflow: hidden;
}

.panel-tarjeta-encabezado {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px 16px;
  padding: 16px clamp(18px, 3vw, 24px);
  border-bottom: 1px solid var(--borde);
}

.panel-tarjeta-titulo {
  display: flex;
  align-items: center;
  gap: 10px;
  margin: 0;
  font-size: 1.0625rem;
  font-weight: 700;
  letter-spacing: -0.01em;
}

.panel-contador {
  min-width: 28px;
  padding: 2px 8px;
  border-radius: 999px;
  background: var(--superficie-alta);
  color: var(--texto-suave);
  font-size: 0.8125rem;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  text-align: center;
}

.panel-nota {
  color: var(--texto-suave);
  font-size: 0.8125rem;
}

/* Formulario: mismos campos que el login */
.panel-formulario {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1.6fr) auto;
  align-items: end;
  gap: 16px;
  margin-top: 18px;
}

.panel-campo {
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
}

.panel-campo label {
  font-size: 0.9375rem;
  font-weight: 600;
}

.panel-campo input {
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

.panel-campo input:hover { border-color: var(--borde-hover); }

.panel-campo input:focus {
  outline: none;
  border-color: var(--acento-hover);
  box-shadow: 0 0 0 4px rgba(86, 111, 255, 0.28);
}

.panel-campo input:-webkit-autofill {
  -webkit-text-fill-color: var(--texto);
  box-shadow: 0 0 0 1000px var(--campo) inset;
  caret-color: var(--texto);
}

.panel-formulario-acciones {
  display: flex;
  gap: 10px;
}

/* Botones */
.panel-boton {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 48px;
  padding: 0 20px;
  border: 1.5px solid transparent;
  border-radius: 10px;
  background: transparent;
  color: var(--texto);
  font: inherit;
  font-size: 0.9375rem;
  font-weight: 600;
  white-space: nowrap;
  cursor: pointer;
  transition: background-color 0.15s, border-color 0.15s, color 0.15s;
}

.panel-boton:focus-visible {
  outline: 3px solid rgba(86, 111, 255, 0.6);
  outline-offset: 2px;
}

.panel-boton:disabled {
  opacity: 0.65;
  cursor: wait;
}

.panel-boton--primario {
  background: var(--acento);
  color: #fff;
}

.panel-boton--primario:hover:not(:disabled) { background: var(--acento-hover); }

.panel-boton--fantasma { border-color: var(--borde); }

.panel-boton--fantasma:hover {
  border-color: var(--borde-hover);
  background: var(--superficie-alta);
}

.panel-boton--peligro {
  border-color: rgba(240, 68, 56, 0.4);
  color: var(--error);
}

.panel-boton--peligro:hover {
  border-color: var(--error-borde);
  background: var(--error-fondo);
}

.panel-boton--peligro-lleno {
  background: var(--error-borde);
  color: #fff;
}

.panel-boton--peligro-lleno:hover { background: #ff5a4f; }

.panel-boton--chico {
  min-height: 36px;
  padding: 0 12px;
  border-radius: 8px;
  font-size: 0.875rem;
}

/* Tablas */
.panel-tabla-scroll { overflow-x: auto; }

.panel-tabla-scroll--alta {
  max-height: 420px;
  overflow-y: auto;
}

.panel-tabla {
  width: 100%;
  border-collapse: collapse;
  font-size: 0.9375rem;
}

.panel-tabla th {
  position: sticky;
  top: 0;
  z-index: 1;
  padding: 12px 16px;
  background: var(--superficie-alta);
  box-shadow: inset 0 -1px 0 var(--borde);
  color: var(--texto-suave);
  font-size: 0.75rem;
  font-weight: 600;
  letter-spacing: 0.06em;
  text-align: left;
  text-transform: uppercase;
  white-space: nowrap;
}

.panel-tabla td {
  padding: 14px 16px;
  border-bottom: 1px solid var(--borde-suave);
  vertical-align: middle;
  overflow-wrap: anywhere;
}

.panel-tabla tbody tr { transition: background-color 0.15s; }
.panel-tabla tbody tr:hover { background: rgba(255, 255, 255, 0.025); }
.panel-tabla tbody tr:last-child td { border-bottom: 0; }

.panel-tabla th:first-child,
.panel-tabla td:first-child { padding-left: clamp(18px, 3vw, 24px); }

.panel-tabla th:last-child,
.panel-tabla td:last-child { padding-right: clamp(18px, 3vw, 24px); }

.panel-celda--id {
  width: 1%;
  color: var(--texto-suave);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.panel-celda--nombre {
  min-width: 140px;
  font-weight: 600;
}

.panel-celda--descripcion {
  min-width: 200px;
  color: var(--texto-suave);
}

.panel-celda--creado_por,
.panel-celda--actualizado_en,
.panel-celda--usuario {
  color: var(--texto-suave);
  white-space: nowrap;
}

.panel-celda--fecha {
  width: 1%;
  color: var(--texto-suave);
  white-space: nowrap;
}

.panel-col-acciones,
.panel-tabla th.panel-col-acciones {
  width: 1%;
  text-align: right;
  white-space: nowrap;
}

.panel-acciones {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

.panel-confirmar {
  color: var(--texto-suave);
  font-size: 0.875rem;
}

.panel-tabla tbody tr.panel-fila--editando { background: rgba(61, 92, 240, 0.12); }

.panel-tabla td.panel-vacio {
  padding: 36px 16px;
  color: var(--texto-suave);
  text-align: center;
}

/* Indicador de sincronización con el back (y con la app móvil) */
.panel-sync {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  color: var(--texto-suave);
  font-size: 0.8125rem;
}

.panel-sync-punto {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: #5b6276;
}

.panel-sync--ok .panel-sync-punto {
  background: var(--exito);
  box-shadow: 0 0 0 3px rgba(60, 207, 145, 0.18);
}

.panel-sync--error { color: var(--error); }

.panel-sync--error .panel-sync-punto {
  background: var(--error-borde);
  box-shadow: 0 0 0 3px rgba(240, 68, 56, 0.2);
}

@media (max-width: 760px) {
  .panel-formulario { grid-template-columns: 1fr; }
  .panel-formulario-acciones .panel-boton { flex: 1; }
}

/* En teléfonos, cada registro se muestra como una ficha en lugar de una fila */
@media (max-width: 640px) {
  .panel-sesion {
    width: 100%;
    justify-content: space-between;
  }

  .panel-tabla th,
  .panel-tabla td { padding: 12px 10px; }

  .panel-tabla--apilable thead { display: none; }

  .panel-tabla--apilable,
  .panel-tabla--apilable tbody,
  .panel-tabla--apilable tr,
  .panel-tabla--apilable td {
    display: block;
    width: 100%;
  }

  .panel-tabla--apilable tr {
    padding: 14px 18px;
    border-bottom: 1px solid var(--borde-suave);
  }

  .panel-tabla--apilable tr:last-child { border-bottom: 0; }

  .panel-tabla--apilable td,
  .panel-tabla--apilable td:first-child,
  .panel-tabla--apilable td:last-child {
    padding: 4px 0;
    border: 0;
  }

  .panel-tabla--apilable td[data-etiqueta] {
    display: grid;
    grid-template-columns: 6.5rem minmax(0, 1fr);
    gap: 12px;
    white-space: normal;
  }

  .panel-tabla--apilable td[data-etiqueta]::before {
    content: attr(data-etiqueta);
    color: var(--texto-suave);
    font-size: 0.75rem;
    font-weight: 600;
    letter-spacing: 0.06em;
    line-height: 1.9;
    text-transform: uppercase;
  }

  .panel-tabla--apilable .panel-col-acciones {
    padding-top: 12px;
    text-align: left;
  }

  .panel-tabla--apilable td.panel-vacio { padding: 28px 18px; }

  .panel-celda--nombre,
  .panel-celda--descripcion { min-width: 0; }

  /* Bitácora: fecha y usuario en una línea, la acción debajo */
  .panel-tabla--bitacora thead { display: none; }

  .panel-tabla--bitacora,
  .panel-tabla--bitacora tbody,
  .panel-tabla--bitacora tr {
    display: block;
    width: 100%;
  }

  .panel-tabla--bitacora tr {
    padding: 12px 18px;
    border-bottom: 1px solid var(--borde-suave);
  }

  .panel-tabla--bitacora tr:last-child { border-bottom: 0; }

  .panel-tabla--bitacora td,
  .panel-tabla--bitacora td:first-child,
  .panel-tabla--bitacora td:last-child {
    display: inline;
    padding: 0;
    border: 0;
    font-size: 0.8125rem;
  }

  .panel-tabla--bitacora td.panel-celda--usuario::before { content: ' · '; }

  .panel-tabla--bitacora td:last-child {
    display: block;
    margin-top: 2px;
    color: var(--texto);
    font-size: 0.9375rem;
  }

  .panel-tabla--bitacora td.panel-vacio {
    padding: 28px 18px;
    color: var(--texto-suave);
  }
}

@media (pointer: coarse) {
  .panel-boton--chico { min-height: 44px; }
}

@media (prefers-reduced-motion: reduce) {
  .panel * { transition: none !important; }
}
`;
