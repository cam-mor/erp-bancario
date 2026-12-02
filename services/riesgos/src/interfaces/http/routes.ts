import type { Express } from 'express';
import { actorFrom, type DomainEvent } from '@erp/shared';
import type { CalcularScoring, GestionarAlertas, ProcesarEventoRiesgo, ScreeningAml } from '../../application/use-cases';

export interface RiesgosUseCases {
  scoring: CalcularScoring;
  screening: ScreeningAml;
  procesarEvento: ProcesarEventoRiesgo;
  alertas: GestionarAlertas;
}

export function riesgosRoutes(uc: RiesgosUseCases) {
  return (app: Express) => {
    app.post('/riesgos/scoring', async (req, res) => {
      const b = req.body ?? {};
      res.json(
        await uc.scoring.execute({
          clienteId: b.clienteId,
          tipoCredito: b.tipoCredito,
          monto: Number(b.monto),
          plazoMeses: Number(b.plazoMeses),
          cuotaMensual: Number(b.cuotaMensual),
          ingresosMensuales: Number(b.ingresosMensuales),
        }),
      );
    });
    app.post('/riesgos/aml/screening', async (req, res) => {
      res.json(await uc.screening.execute(req.body ?? {}));
    });
    app.get('/riesgos/alertas', async (req, res) => {
      const { estado, clienteId } = req.query as Record<string, string | undefined>;
      res.json(await uc.alertas.listar({ estado, clienteId }));
    });
    app.post('/riesgos/alertas/:id/cierre', async (req, res) => {
      res.json(await uc.alertas.cerrar({ id: req.params.id, actor: actorFrom(req), observacion: req.body?.observacion }));
    });
    app.get('/riesgos/indicadores', async (_req, res) => {
      res.json(await uc.alertas.indicadores());
    });

    // Suscriptor del bus de eventos (interno).
    app.post('/events', async (req, res) => {
      const generadas = await uc.procesarEvento.execute(req.body as DomainEvent);
      res.status(202).json({ alertasGeneradas: generadas });
    });
  };
}
