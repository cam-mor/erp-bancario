import { randomUUID } from 'node:crypto';
import { HttpEventPublisher, createService, env, envInt, startService } from '@erp/shared';
import {
  ConsultarCredito,
  DesembolsarCredito,
  EvaluarCredito,
  ListarCreditos,
  PagarCuota,
  SimularCredito,
  SolicitarCredito,
} from './application/use-cases';
import {
  HttpCaptacionGateway,
  HttpClientesGateway,
  HttpRiesgosGateway,
  InMemoryCreditoRepository,
} from './infrastructure/adapters';
import { colocacionRoutes } from './interfaces/http/routes';

const NAME = 'colocacion';
const repo = new InMemoryCreditoRepository();
const events = new HttpEventPublisher(env('BROKER_URL', 'http://localhost:3010'));
const clientes = new HttpClientesGateway(env('CLIENTES_URL', 'http://localhost:3001'));
const captacion = new HttpCaptacionGateway(env('CAPTACION_URL', 'http://localhost:3002'));
const riesgos = new HttpRiesgosGateway(env('RIESGOS_URL', 'http://localhost:3004'));
const ids = { nuevo: () => randomUUID() };

const app = createService({
  name: NAME,
  routes: colocacionRoutes({
    simular: new SimularCredito(),
    solicitar: new SolicitarCredito(repo, clientes, events, ids),
    evaluar: new EvaluarCredito(repo, riesgos, events),
    desembolsar: new DesembolsarCredito(repo, captacion, events),
    pagarCuota: new PagarCuota(repo, captacion, events),
    consultar: new ConsultarCredito(repo),
    listar: new ListarCreditos(repo),
  }),
});

startService(app, NAME, envInt('PORT', 3003));
