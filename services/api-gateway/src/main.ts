import express from 'express';
import cors from 'cors';
import { envInt } from '@erp/shared';
import { SERVICIOS, RUTAS } from './config/routes';
import { rateLimit } from './middleware/rate-limit';
import { proxy } from './proxy';

const NAME = 'api-gateway';
const PORT = envInt('PORT', 8080);

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', true);
app.use(cors({ exposedHeaders: ['x-request-id', 'x-served-by'] }));
app.use(express.json({ limit: '1mb' }));

app.use((req, res, next) => {
  const start = Date.now();
  res.on('finish', () => {
    console.log(
      JSON.stringify({ ts: new Date().toISOString(), service: NAME, method: req.method, path: req.originalUrl, status: res.statusCode, durationMs: Date.now() - start, role: req.header('x-role') }),
    );
  });
  next();
});

app.get('/health', (_req, res) => {
  res.json({ status: 'UP', service: NAME });
});

/** Estado agregado de la plataforma (observabilidad). */
app.get('/api/health', async (_req, res) => {
  const resultados = await Promise.all(
    Object.entries(SERVICIOS).map(async ([nombre, url]) => {
      const inicio = Date.now();
      try {
        const r = await fetch(`${url}/health`, { signal: AbortSignal.timeout(2000) });
        return { servicio: nombre, estado: r.ok ? 'UP' : 'DOWN', latenciaMs: Date.now() - inicio };
      } catch {
        return { servicio: nombre, estado: 'DOWN', latenciaMs: Date.now() - inicio };
      }
    }),
  );
  const todosArriba = resultados.every((r) => r.estado === 'UP');
  res.status(todosArriba ? 200 : 207).json({ estado: todosArriba ? 'UP' : 'DEGRADADO', servicios: resultados });
});

app.get('/api/rutas', (_req, res) => {
  res.json(RUTAS.map(({ prefijo, servicio, escritura, lectura }) => ({ prefijo, servicio, escritura, lectura: lectura ?? 'TODOS' })));
});

app.use('/api', rateLimit(600), proxy);

app.listen(PORT, () => console.log(`[${NAME}] escuchando en http://localhost:${PORT}`));
