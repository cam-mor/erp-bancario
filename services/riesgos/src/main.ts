import { createService, envInt, startService } from '@erp/shared';
import { CalcularScoring, GestionarAlertas, ProcesarEventoRiesgo, ScreeningAml } from './application/use-cases';
import { InMemoryAlertaRepository, StaticListaRestrictivaRepository } from './infrastructure/repositories';
import { riesgosRoutes } from './interfaces/http/routes';

const NAME = 'riesgos';
const alertas = new InMemoryAlertaRepository();
const listas = new StaticListaRestrictivaRepository();

const app = createService({
  name: NAME,
  routes: riesgosRoutes({
    scoring: new CalcularScoring(alertas),
    screening: new ScreeningAml(listas),
    procesarEvento: new ProcesarEventoRiesgo(alertas),
    alertas: new GestionarAlertas(alertas),
  }),
});

startService(app, NAME, envInt('PORT', 3004));
