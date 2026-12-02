import { createService, envInt, startService } from '@erp/shared';
import { CadenaAuditoria } from './domain/registro';
import { ConsultarTrazabilidad, RegistrarEventoAuditoria, VerificarIntegridad } from './application/use-cases';
import { InMemoryRegistroRepository, Sha256Hasher } from './infrastructure/adapters';
import { auditoriaRoutes } from './interfaces/http/routes';

const NAME = 'auditoria';
const repo = new InMemoryRegistroRepository();
const cadena = new CadenaAuditoria(new Sha256Hasher());

const app = createService({
  name: NAME,
  routes: auditoriaRoutes({
    registrar: new RegistrarEventoAuditoria(repo, cadena),
    consultar: new ConsultarTrazabilidad(repo),
    verificar: new VerificarIntegridad(repo, cadena),
  }),
});

startService(app, NAME, envInt('PORT', 3006));
