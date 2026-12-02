import type { Express } from 'express';
import { actorFrom } from '@erp/shared';
import type {
  ActualizarCliente,
  ConsultarCliente,
  ListarClientes,
  RegistrarCliente,
  VerificarKyc,
} from '../../application/use-cases';

export interface ClienteControllers {
  registrar: RegistrarCliente;
  actualizar: ActualizarCliente;
  verificarKyc: VerificarKyc;
  consultar: ConsultarCliente;
  listar: ListarClientes;
}

/** Adaptador de entrada HTTP: traduce peticiones REST a casos de uso. */
export function clienteRoutes(uc: ClienteControllers) {
  return (app: Express) => {
    app.get('/clientes', async (req, res) => {
      const { tipo, ciudad, texto } = req.query as Record<string, string | undefined>;
      res.json(await uc.listar.execute({ tipo: tipo as never, ciudad: ciudad as never, texto }));
    });

    app.get('/clientes/:id', async (req, res) => {
      res.json(await uc.consultar.execute(req.params.id));
    });

    app.post('/clientes', async (req, res) => {
      const b = req.body ?? {};
      const cliente = await uc.registrar.execute({
        tipo: b.tipo,
        tipoDocumento: b.tipoDocumento,
        numeroDocumento: String(b.numeroDocumento ?? ''),
        nombre: b.nombre,
        email: b.email,
        telefono: b.telefono,
        ciudad: b.ciudad,
        ingresosMensuales: Number(b.ingresosMensuales ?? 0),
        actor: actorFrom(req),
      });
      res.status(201).json(cliente);
    });

    app.patch('/clientes/:id', async (req, res) => {
      const b = req.body ?? {};
      res.json(
        await uc.actualizar.execute({
          id: req.params.id,
          actor: actorFrom(req),
          datos: {
            email: b.email,
            telefono: b.telefono,
            ciudad: b.ciudad,
            ingresosMensuales: b.ingresosMensuales === undefined ? undefined : Number(b.ingresosMensuales),
          },
        }),
      );
    });

    app.post('/clientes/:id/kyc', async (req, res) => {
      res.json(await uc.verificarKyc.execute({ id: req.params.id, actor: actorFrom(req) }));
    });
  };
}
