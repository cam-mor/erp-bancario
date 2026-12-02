import { createService, envInt, startService } from '@erp/shared';
import { BalanceComprobacion, ConsultarLibroDiario, ContabilizarEvento } from './application/use-cases';
import { InMemoryAsientoRepository } from './infrastructure/in-memory-asiento-repository';
import { contabilidadRoutes } from './interfaces/http/routes';

const NAME = 'contabilidad';
const repo = new InMemoryAsientoRepository();

const app = createService({
  name: NAME,
  routes: contabilidadRoutes({
    contabilizar: new ContabilizarEvento(repo),
    libroDiario: new ConsultarLibroDiario(repo),
    balance: new BalanceComprobacion(repo),
  }),
});

startService(app, NAME, envInt('PORT', 3005));
