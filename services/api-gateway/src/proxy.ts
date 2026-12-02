import { randomUUID } from 'node:crypto';
import type { RequestHandler } from 'express';
import { autorizado, resolverRuta } from './config/routes';

const HEADERS_REENVIADOS = ['content-type', 'accept', 'x-actor', 'x-role'];

/**
 * Proxy inverso: resuelve el microservicio destino, valida el rol del
 * usuario (RBAC), propaga identidad y correlation-id, y reenvía la petición.
 */
export const proxy: RequestHandler = async (req, res) => {
  // req.path es relativo al punto de montaje (/api); se usa la URL original completa.
  const path = req.originalUrl.split('?')[0] ?? '';
  // Evita path traversal hacia rutas internas (/internal, /events) de los servicios.
  if (/\.\.|%2e|%2f|\\/i.test(path)) {
    res.status(400).json({ error: { code: 'BAD_REQUEST', message: 'Ruta inválida' } });
    return;
  }
  const ruta = resolverRuta(path);
  if (!ruta) {
    res.status(404).json({ error: { code: 'NOT_FOUND', message: `No hay servicio para ${req.path}` } });
    return;
  }

  const rol = req.header('x-role') ?? '';
  if (!rol) {
    res.status(401).json({ error: { code: 'UNAUTHENTICATED', message: 'Debe indicar el rol del usuario (x-role)' } });
    return;
  }
  if (!autorizado(ruta, req.method, rol)) {
    res.status(403).json({ error: { code: 'FORBIDDEN', message: `El rol ${rol} no puede ejecutar ${req.method} sobre ${ruta.prefijo}` } });
    return;
  }

  const requestId = req.header('x-request-id') ?? randomUUID();
  const headers: Record<string, string> = { 'x-request-id': requestId };
  for (const h of HEADERS_REENVIADOS) {
    const v = req.header(h);
    if (v) headers[h] = v;
  }

  const destino = `${ruta.destino}${req.originalUrl.replace(/^\/api/, '')}`;
  const tieneCuerpo = !['GET', 'HEAD'].includes(req.method);
  if (tieneCuerpo) headers['content-type'] = 'application/json';
  try {
    const upstream = await fetch(destino, {
      method: req.method,
      headers,
      body: tieneCuerpo ? JSON.stringify(req.body ?? {}) : undefined,
    });
    res.status(upstream.status);
    res.setHeader('x-request-id', requestId);
    res.setHeader('x-served-by', ruta.servicio);
    const tipo = upstream.headers.get('content-type');
    if (tipo) res.setHeader('content-type', tipo);
    res.send(Buffer.from(await upstream.arrayBuffer()));
  } catch (error) {
    res.status(503).json({
      error: { code: 'SERVICE_UNAVAILABLE', message: `El servicio ${ruta.servicio} no está disponible: ${(error as Error).message}` },
    });
  }
};
