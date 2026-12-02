import express, { type Express, type ErrorRequestHandler, type Request } from 'express';
import cors from 'cors';
import { DomainError, type DomainErrorCode } from '../../domain/errors';

const STATUS_BY_CODE: Record<DomainErrorCode, number> = {
  VALIDATION_ERROR: 400,
  NOT_FOUND: 404,
  CONFLICT: 409,
  BUSINESS_RULE: 422,
  UPSTREAM_ERROR: 502,
};

export interface ServiceOptions {
  name: string;
  routes: (app: Express) => void;
}

/**
 * Crea una aplicación Express con los elementos transversales comunes:
 * CORS, JSON, logging estructurado (observabilidad), health check y
 * traducción de errores de dominio a respuestas HTTP.
 */
export function createService({ name, routes }: ServiceOptions): Express {
  const app = express();
  app.disable('x-powered-by');
  app.use(cors());
  app.use(express.json({ limit: '1mb' }));

  app.use((req, res, next) => {
    const start = Date.now();
    res.on('finish', () => {
      if (req.path === '/health') return;
      console.log(
        JSON.stringify({
          ts: new Date().toISOString(),
          service: name,
          method: req.method,
          path: req.originalUrl,
          status: res.statusCode,
          durationMs: Date.now() - start,
          requestId: req.header('x-request-id'),
          actor: req.header('x-actor'),
        }),
      );
    });
    next();
  });

  app.get('/health', (_req, res) => {
    res.json({ status: 'UP', service: name, timestamp: new Date().toISOString() });
  });

  routes(app);

  app.use((_req, res) => {
    res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Ruta no encontrada' } });
  });
  app.use(errorHandler);
  return app;
}

const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  if (err instanceof DomainError) {
    res.status(STATUS_BY_CODE[err.code] ?? 422).json({ error: { code: err.code, message: err.message } });
    return;
  }
  if (err?.type === 'entity.parse.failed') {
    res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'JSON inválido' } });
    return;
  }
  console.error(err);
  res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Error interno del servidor' } });
};

export function startService(app: Express, name: string, port: number): void {
  app.listen(port, () => console.log(`[${name}] escuchando en http://localhost:${port}`));
}

/** Identidad del usuario que origina la operación (propagada por el API Gateway). */
export function actorFrom(req: Request): string {
  return req.header('x-actor') ?? 'anonimo';
}
