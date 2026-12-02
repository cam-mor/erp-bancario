import { randomUUID } from 'node:crypto';
import { HttpEventPublisher, createService, env, envInt, startService } from '@erp/shared';
import {
  ActualizarCliente,
  ConsultarCliente,
  ListarClientes,
  RegistrarCliente,
  VerificarKyc,
} from './application/use-cases';
import { InMemoryClienteRepository } from './infrastructure/in-memory-cliente-repository';
import { HttpRiesgosGateway } from './infrastructure/http-riesgos-gateway';
import { clienteRoutes } from './interfaces/http/cliente-routes';

// Composition root: única parte del servicio que conoce las implementaciones concretas.
const NAME = 'clientes';
const repo = new InMemoryClienteRepository();
const events = new HttpEventPublisher(env('BROKER_URL', 'http://localhost:3010'));
const riesgos = new HttpRiesgosGateway(env('RIESGOS_URL', 'http://localhost:3004'));
const ids = { nuevo: () => randomUUID() };

const app = createService({
  name: NAME,
  routes: clienteRoutes({
    registrar: new RegistrarCliente(repo, events, ids),
    actualizar: new ActualizarCliente(repo, events),
    verificarKyc: new VerificarKyc(repo, riesgos, events),
    consultar: new ConsultarCliente(repo),
    listar: new ListarClientes(repo),
  }),
});

startService(app, NAME, envInt('PORT', 3001));
