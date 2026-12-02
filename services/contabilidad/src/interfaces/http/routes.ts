import type { Express } from 'express';
import type { DomainEvent } from '@erp/shared';
import { PLAN_CUENTAS } from '../../domain/plan-cuentas';
import type { BalanceComprobacion, ConsultarLibroDiario, ContabilizarEvento } from '../../application/use-cases';

export interface ContabilidadUseCases {
  contabilizar: ContabilizarEvento;
  libroDiario: ConsultarLibroDiario;
  balance: BalanceComprobacion;
}

export function contabilidadRoutes(uc: ContabilidadUseCases) {
  return (app: Express) => {
    app.get('/contabilidad/plan-cuentas', (_req, res) => {
      res.json(Object.values(PLAN_CUENTAS));
    });
    app.get('/contabilidad/asientos', async (_req, res) => {
      res.json(await uc.libroDiario.execute());
    });
    app.get('/contabilidad/balance', async (_req, res) => {
      res.json(await uc.balance.execute());
    });
    // Suscriptor del bus de eventos (interno).
    app.post('/events', async (req, res) => {
      res.status(202).json(await uc.contabilizar.execute(req.body as DomainEvent));
    });
  };
}
