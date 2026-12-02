import type { Express } from 'express';
import type { DomainEvent } from '@erp/shared';
import type { ConsultarTrazabilidad, RegistrarEventoAuditoria, VerificarIntegridad } from '../../application/use-cases';

export interface AuditoriaUseCases {
  registrar: RegistrarEventoAuditoria;
  consultar: ConsultarTrazabilidad;
  verificar: VerificarIntegridad;
}

export function auditoriaRoutes(uc: AuditoriaUseCases) {
  return (app: Express) => {
    app.get('/auditoria/registros', async (req, res) => {
      const q = req.query as Record<string, string | undefined>;
      res.json(
        await uc.consultar.execute({
          aggregateId: q.aggregateId,
          tipo: q.tipo,
          actor: q.actor,
          servicio: q.servicio,
          limite: q.limite ? Number(q.limite) : undefined,
        }),
      );
    });
    app.get('/auditoria/integridad', async (_req, res) => {
      res.json(await uc.verificar.execute());
    });
    // Suscriptor del bus de eventos (interno).
    app.post('/events', async (req, res) => {
      res.status(202).json(await uc.registrar.execute(req.body as DomainEvent));
    });
  };
}
