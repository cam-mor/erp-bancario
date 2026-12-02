import type { RequestHandler } from 'express';

/** Rate limiting por IP con ventana fija (en la nube: AWS WAF + API Gateway throttling). */
export function rateLimit(maxPorMinuto: number): RequestHandler {
  const ventanas = new Map<string, { inicio: number; conteo: number }>();
  return (req, res, next) => {
    const ip = req.ip ?? 'desconocida';
    const ahora = Date.now();
    const v = ventanas.get(ip);
    if (!v || ahora - v.inicio > 60_000) {
      ventanas.set(ip, { inicio: ahora, conteo: 1 });
      return next();
    }
    v.conteo++;
    res.setHeader('x-ratelimit-remaining', Math.max(0, maxPorMinuto - v.conteo));
    if (v.conteo > maxPorMinuto) {
      res.status(429).json({ error: { code: 'RATE_LIMIT', message: 'Demasiadas solicitudes, intente en un minuto' } });
      return;
    }
    next();
  };
}
