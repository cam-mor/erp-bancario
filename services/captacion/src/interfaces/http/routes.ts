import type { Express } from 'express';
import { actorFrom } from '@erp/shared';
import type {
  AbrirCuenta,
  ConsultarCuenta,
  Depositar,
  LiquidarIntereses,
  ListarCuentas,
  MovimientoInterno,
  Retirar,
  Transferir,
} from '../../application/cuenta-use-cases';
import type { ConstituirCdt, ListarCdts, RedimirCdt, SimularCdt } from '../../application/cdt-use-cases';

export interface CaptacionUseCases {
  abrirCuenta: AbrirCuenta;
  depositar: Depositar;
  retirar: Retirar;
  transferir: Transferir;
  consultarCuenta: ConsultarCuenta;
  listarCuentas: ListarCuentas;
  liquidarIntereses: LiquidarIntereses;
  movimientoInterno: MovimientoInterno;
  constituirCdt: ConstituirCdt;
  redimirCdt: RedimirCdt;
  listarCdts: ListarCdts;
  simularCdt: SimularCdt;
}

export function captacionRoutes(uc: CaptacionUseCases) {
  return (app: Express) => {
    // ---- Cuentas (UC-002, UC-003, UC-005, UC-010) ----
    app.get('/cuentas', async (req, res) => {
      res.json(await uc.listarCuentas.execute({ clienteId: req.query.clienteId as string | undefined }));
    });
    app.get('/cuentas/:id', async (req, res) => {
      res.json(await uc.consultarCuenta.execute(req.params.id));
    });
    app.post('/cuentas', async (req, res) => {
      const b = req.body ?? {};
      res.status(201).json(
        await uc.abrirCuenta.execute({
          clienteId: b.clienteId,
          tipo: b.tipo,
          montoInicial: Number(b.montoInicial ?? 0),
          actor: actorFrom(req),
        }),
      );
    });
    app.post('/cuentas/:id/depositos', async (req, res) => {
      const b = req.body ?? {};
      res.status(201).json(
        await uc.depositar.execute({ cuentaId: req.params.id, monto: Number(b.monto), canal: b.canal, descripcion: b.descripcion, actor: actorFrom(req) }),
      );
    });
    app.post('/cuentas/:id/retiros', async (req, res) => {
      const b = req.body ?? {};
      res.status(201).json(
        await uc.retirar.execute({ cuentaId: req.params.id, monto: Number(b.monto), canal: b.canal, descripcion: b.descripcion, actor: actorFrom(req) }),
      );
    });
    app.post('/cuentas/transferencias', async (req, res) => {
      const b = req.body ?? {};
      res.status(201).json(
        await uc.transferir.execute({
          cuentaOrigenId: b.cuentaOrigenId,
          cuentaDestinoId: b.cuentaDestinoId,
          monto: Number(b.monto),
          actor: actorFrom(req),
        }),
      );
    });
    app.post('/cuentas/procesos/liquidar-intereses', async (req, res) => {
      res.json(await uc.liquidarIntereses.execute({ dias: Number(req.body?.dias ?? 30), actor: actorFrom(req) }));
    });

    // ---- CDT (UC-004) ----
    app.get('/cdts', async (req, res) => {
      res.json(await uc.listarCdts.execute({ clienteId: req.query.clienteId as string | undefined }));
    });
    app.post('/cdts/simulacion', (req, res) => {
      res.json(uc.simularCdt.execute({ monto: Number(req.body?.monto), plazoDias: Number(req.body?.plazoDias) }));
    });
    app.post('/cdts', async (req, res) => {
      const b = req.body ?? {};
      res.status(201).json(
        await uc.constituirCdt.execute({
          cuentaOrigenId: b.cuentaOrigenId,
          monto: Number(b.monto),
          plazoDias: Number(b.plazoDias),
          actor: actorFrom(req),
        }),
      );
    });
    app.post('/cdts/:id/redencion', async (req, res) => {
      const b = req.body ?? {};
      res.json(
        await uc.redimirCdt.execute({
          cdtId: req.params.id,
          cuentaDestinoId: b.cuentaDestinoId,
          fechaSimulada: b.fechaSimulada,
          actor: actorFrom(req),
        }),
      );
    });

    // ---- Endpoints internos (red privada, no expuestos por el API Gateway) ----
    app.post('/internal/cuentas/:id/desembolsos', async (req, res) => {
      res.status(201).json(
        await uc.movimientoInterno.acreditarDesembolso({ cuentaId: req.params.id, monto: Number(req.body?.monto), referencia: req.body?.referencia }),
      );
    });
    app.post('/internal/cuentas/:id/debitos-credito', async (req, res) => {
      res.status(201).json(
        await uc.movimientoInterno.debitarPagoCredito({ cuentaId: req.params.id, monto: Number(req.body?.monto), referencia: req.body?.referencia }),
      );
    });
  };
}
