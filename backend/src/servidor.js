import { app } from './app.js';
import { config } from './config.js';
import { pool } from './db.js';

const servidor = app.listen(config.puerto, config.host, (error) => {
  if (error) {
    console.error(
      error.code === 'EADDRINUSE'
        ? `El puerto ${config.puerto} ya está ocupado (¿está corriendo el back simulado?). Detenlo primero.`
        : error,
    );
    process.exit(1);
  }
  console.log(`API lista en http://${config.host}:${config.puerto}/api`);
});

// Cierre ordenado: Docker y Kubernetes mandan SIGTERM antes de detener el contenedor
for (const senal of ['SIGTERM', 'SIGINT']) {
  process.on(senal, () => {
    servidor.close(() => pool.end().then(() => process.exit(0)));
  });
}
