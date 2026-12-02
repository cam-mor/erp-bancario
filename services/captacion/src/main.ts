import { randomUUID } from 'node:crypto';
import { HttpEventPublisher, createService, env, envInt, startService } from '@erp/shared';
import {
  AbrirCuenta,
  ConsultarCuenta,
  Depositar,
  LiquidarIntereses,
  ListarCuentas,
  MovimientoInterno,
  Retirar,
  Transferir,
} from './application/cuenta-use-cases';
import { ConstituirCdt, ListarCdts, RedimirCdt, SimularCdt } from './application/cdt-use-cases';
import { InMemoryCdtRepository, InMemoryCuentaRepository } from './infrastructure/in-memory-repositories';
import { HttpClientesGateway } from './infrastructure/http-clientes-gateway';
import { captacionRoutes } from './interfaces/http/routes';

const NAME = 'captacion';
const cuentas = new InMemoryCuentaRepository();
const cdts = new InMemoryCdtRepository();
const events = new HttpEventPublisher(env('BROKER_URL', 'http://localhost:3010'));
const clientes = new HttpClientesGateway(env('CLIENTES_URL', 'http://localhost:3001'));
const ids = { nuevo: () => randomUUID() };

const app = createService({
  name: NAME,
  routes: captacionRoutes({
    abrirCuenta: new AbrirCuenta(cuentas, clientes, events, ids),
    depositar: new Depositar(cuentas, events),
    retirar: new Retirar(cuentas, events),
    transferir: new Transferir(cuentas, events),
    consultarCuenta: new ConsultarCuenta(cuentas),
    listarCuentas: new ListarCuentas(cuentas),
    liquidarIntereses: new LiquidarIntereses(cuentas, events),
    movimientoInterno: new MovimientoInterno(cuentas),
    constituirCdt: new ConstituirCdt(cdts, cuentas, events, ids),
    redimirCdt: new RedimirCdt(cdts, cuentas, events),
    listarCdts: new ListarCdts(cdts),
    simularCdt: new SimularCdt(),
  }),
});

startService(app, NAME, envInt('PORT', 3002));
