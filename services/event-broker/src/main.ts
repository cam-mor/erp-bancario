import { createService, env, envInt, startService, type DomainEvent } from '@erp/shared';
import { PublicarEvento } from './application/publicar-evento';
import type { Suscriptor } from './domain/broker';
import { HttpEntregador } from './infrastructure/http-entregador';

const NAME = 'event-broker';

// SUBSCRIBERS="nombre=url,nombre=url"
const suscriptores: Suscriptor[] = env(
  'SUBSCRIBERS',
  'contabilidad=http://localhost:3005/events,auditoria=http://localhost:3006/events,riesgos=http://localhost:3004/events',
)
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean)
  .map((s) => {
    const [nombre, url] = s.split('=');
    return { nombre: nombre!, url: url! };
  });

const publicar = new PublicarEvento(suscriptores, new HttpEntregador());

const app = createService({
  name: NAME,
  routes: (app) => {
    app.post('/publish', (req, res) => {
      const r = publicar.execute(req.body as DomainEvent);
      res.status(202).json({ aceptado: true, eventoId: r.evento.id });
    });
    app.get('/eventos', (req, res) => {
      res.json(publicar.listar(Number(req.query.limite ?? 50), req.query.tipo as string | undefined));
    });
    app.get('/eventos/estadisticas', (_req, res) => {
      res.json(publicar.estadisticas());
    });
  },
});

startService(app, NAME, envInt('PORT', 3010));
