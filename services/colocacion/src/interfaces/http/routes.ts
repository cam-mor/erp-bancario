import type { Express } from 'express';
import { actorFrom } from '@erp/shared';
import { PRODUCTOS_CREDITO } from '../../domain/productos';
import type {
  ConsultarCredito,
  DesembolsarCredito,
  EvaluarCredito,
  ListarCreditos,
  PagarCuota,
  SimularCredito,
  SolicitarCredito,
} from '../../application/use-cases';

export interface ColocacionUseCases {
  simular: SimularCredito;
  solicitar: SolicitarCredito;
  evaluar: EvaluarCredito;
  desembolsar: DesembolsarCredito;
  pagarCuota: PagarCuota;
  consultar: ConsultarCredito;
  listar: ListarCreditos;
}

export function colocacionRoutes(uc: ColocacionUseCases) {
  return (app: Express) => {
    app.get('/creditos/productos', (_req, res) => {
      res.json(PRODUCTOS_CREDITO);
    });
    app.post('/creditos/simulacion', (req, res) => {
      const b = req.body ?? {};
      res.json(uc.simular.execute({ tipo: b.tipo, monto: Number(b.monto), plazoMeses: Number(b.plazoMeses) }));
    });
    app.get('/creditos', async (req, res) => {
      const { clienteId, estado } = req.query as Record<string, string | undefined>;
      res.json(await uc.listar.execute({ clienteId, estado: estado as never }));
    });
    app.get('/creditos/:id', async (req, res) => {
      res.json(await uc.consultar.execute(req.params.id));
    });
    app.post('/creditos', async (req, res) => {
      const b = req.body ?? {};
      res.status(201).json(
        await uc.solicitar.execute({
          clienteId: b.clienteId,
          tipo: b.tipo,
          monto: Number(b.monto),
          plazoMeses: Number(b.plazoMeses),
          actor: actorFrom(req),
        }),
      );
    });
    app.post('/creditos/:id/evaluacion', async (req, res) => {
      res.json(await uc.evaluar.execute({ creditoId: req.params.id, actor: actorFrom(req) }));
    });
    app.post('/creditos/:id/desembolso', async (req, res) => {
      res.json(await uc.desembolsar.execute({ creditoId: req.params.id, cuentaId: req.body?.cuentaId, actor: actorFrom(req) }));
    });
    app.post('/creditos/:id/pagos', async (req, res) => {
      res.status(201).json(await uc.pagarCuota.execute({ creditoId: req.params.id, cuentaId: req.body?.cuentaId || undefined, actor: actorFrom(req) }));
    });
  };
}
