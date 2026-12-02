/**
 * Backend de demostración que corre dentro del navegador (GitHub Pages).
 *
 * Reutiliza SIN cambios las capas de dominio y casos de uso de cada
 * microservicio; solo reemplaza los adaptadores de infraestructura:
 *  - gateways HTTP entre servicios  → llamadas en proceso
 *  - broker de eventos HTTP         → bus en memoria
 *  - API Gateway                    → mismo RBAC (services/api-gateway/src/config/routes.ts)
 * Es una demostración directa de la independencia del dominio que propone
 * Clean Architecture.
 */
import { DomainError, type DomainErrorCode, type DomainEvent, type EventPublisher } from '@erp/shared';

// Clientes
import {
  ActualizarCliente,
  ConsultarCliente,
  ListarClientes,
  RegistrarCliente,
  VerificarKyc,
} from '../../../../services/clientes/src/application/use-cases';
import { InMemoryClienteRepository } from '../../../../services/clientes/src/infrastructure/in-memory-cliente-repository';
// Captación
import {
  AbrirCuenta,
  ConsultarCuenta,
  Depositar,
  LiquidarIntereses,
  ListarCuentas,
  MovimientoInterno,
  Retirar,
  Transferir,
} from '../../../../services/captacion/src/application/cuenta-use-cases';
import { ConstituirCdt, ListarCdts, RedimirCdt, SimularCdt } from '../../../../services/captacion/src/application/cdt-use-cases';
import { InMemoryCdtRepository, InMemoryCuentaRepository } from '../../../../services/captacion/src/infrastructure/in-memory-repositories';
// Colocación
import {
  ConsultarCredito,
  DesembolsarCredito,
  EvaluarCredito,
  ListarCreditos,
  PagarCuota,
  SimularCredito,
  SolicitarCredito,
} from '../../../../services/colocacion/src/application/use-cases';
import { InMemoryCreditoRepository } from '../../../../services/colocacion/src/infrastructure/adapters';
import { PRODUCTOS_CREDITO } from '../../../../services/colocacion/src/domain/productos';
// Riesgos
import { CalcularScoring, GestionarAlertas, ProcesarEventoRiesgo, ScreeningAml } from '../../../../services/riesgos/src/application/use-cases';
import { InMemoryAlertaRepository, StaticListaRestrictivaRepository } from '../../../../services/riesgos/src/infrastructure/repositories';
// Contabilidad
import { BalanceComprobacion, ConsultarLibroDiario, ContabilizarEvento } from '../../../../services/contabilidad/src/application/use-cases';
import { InMemoryAsientoRepository } from '../../../../services/contabilidad/src/infrastructure/in-memory-asiento-repository';
import { PLAN_CUENTAS } from '../../../../services/contabilidad/src/domain/plan-cuentas';
// Auditoría
import { CadenaAuditoria } from '../../../../services/auditoria/src/domain/registro';
import { ConsultarTrazabilidad, RegistrarEventoAuditoria, VerificarIntegridad } from '../../../../services/auditoria/src/application/use-cases';
import { InMemoryRegistroRepository, Sha256Hasher } from '../../../../services/auditoria/src/infrastructure/adapters';
// API Gateway (RBAC)
import { RUTAS, autorizado, resolverRuta } from '../../../../services/api-gateway/src/config/routes';

const ids = { nuevo: () => crypto.randomUUID() };

// ---------- Servicios transversales (consumidores de eventos) ----------
const asientos = new InMemoryAsientoRepository();
const contabilizar = new ContabilizarEvento(asientos);
const alertasRepo = new InMemoryAlertaRepository();
const procesarRiesgo = new ProcesarEventoRiesgo(alertasRepo);
const registros = new InMemoryRegistroRepository();
const cadena = new CadenaAuditoria(new Sha256Hasher());
const registrarAuditoria = new RegistrarEventoAuditoria(registros, cadena);

interface EventoRegistrado {
  evento: DomainEvent;
  recibidoEn: string;
  entregas: { suscriptor: string; estado: 'ENTREGADO' | 'FALLIDO'; intentos: number }[];
}

/** Bus de eventos en memoria: reemplaza al event-broker HTTP (MSK en producción). */
class BusEnMemoria implements EventPublisher {
  readonly log: EventoRegistrado[] = [];
  private readonly suscriptores: [string, (e: DomainEvent) => Promise<unknown>][] = [
    ['contabilidad', (e) => contabilizar.execute(e)],
    ['auditoria', (e) => registrarAuditoria.execute(e)],
    ['riesgos', (e) => procesarRiesgo.execute(e)],
  ];

  async publish(evento: DomainEvent): Promise<void> {
    const registro: EventoRegistrado = { evento, recibidoEn: new Date().toISOString(), entregas: [] };
    this.log.push(registro);
    for (const [nombre, handler] of this.suscriptores) {
      try {
        await handler(evento);
        registro.entregas.push({ suscriptor: nombre, estado: 'ENTREGADO', intentos: 1 });
      } catch (error) {
        console.warn(`[demo-bus] ${nombre} falló procesando ${evento.type}`, error);
        registro.entregas.push({ suscriptor: nombre, estado: 'FALLIDO', intentos: 1 });
      }
    }
  }
}
const bus = new BusEnMemoria();

// ---------- Riesgos ----------
const scoring = new CalcularScoring(alertasRepo);
const screening = new ScreeningAml(new StaticListaRestrictivaRepository());
const alertas = new GestionarAlertas(alertasRepo);

// ---------- Clientes ----------
const clientesRepo = new InMemoryClienteRepository();
const consultarCliente = new ConsultarCliente(clientesRepo);
const clientesUC = {
  registrar: new RegistrarCliente(clientesRepo, bus, ids),
  actualizar: new ActualizarCliente(clientesRepo, bus),
  verificarKyc: new VerificarKyc(clientesRepo, { screeningAml: (i) => screening.execute(i) }, bus),
  consultar: consultarCliente,
  listar: new ListarClientes(clientesRepo),
};
const clientesGateway = { obtener: (id: string) => consultarCliente.execute(id) };

// ---------- Captación ----------
const cuentasRepo = new InMemoryCuentaRepository();
const cdtsRepo = new InMemoryCdtRepository();
const consultarCuenta = new ConsultarCuenta(cuentasRepo);
const movimientoInterno = new MovimientoInterno(cuentasRepo);
const captacionUC = {
  abrirCuenta: new AbrirCuenta(cuentasRepo, clientesGateway, bus, ids),
  depositar: new Depositar(cuentasRepo, bus),
  retirar: new Retirar(cuentasRepo, bus),
  transferir: new Transferir(cuentasRepo, bus),
  consultarCuenta,
  listarCuentas: new ListarCuentas(cuentasRepo),
  liquidarIntereses: new LiquidarIntereses(cuentasRepo, bus),
  constituirCdt: new ConstituirCdt(cdtsRepo, cuentasRepo, bus, ids),
  redimirCdt: new RedimirCdt(cdtsRepo, cuentasRepo, bus),
  listarCdts: new ListarCdts(cdtsRepo),
  simularCdt: new SimularCdt(),
};

// ---------- Colocación ----------
const creditosRepo = new InMemoryCreditoRepository();
const captacionGateway = {
  obtenerCuenta: (id: string) => consultarCuenta.execute(id),
  acreditarDesembolso: async (cuentaId: string, monto: number, referencia: string) => {
    await movimientoInterno.acreditarDesembolso({ cuentaId, monto, referencia });
  },
  debitarPago: async (cuentaId: string, monto: number, referencia: string) => {
    await movimientoInterno.debitarPagoCredito({ cuentaId, monto, referencia });
  },
};
const colocacionUC = {
  simular: new SimularCredito(),
  solicitar: new SolicitarCredito(creditosRepo, clientesGateway, bus, ids),
  evaluar: new EvaluarCredito(creditosRepo, { scoring: (i) => scoring.execute(i) }, bus),
  desembolsar: new DesembolsarCredito(creditosRepo, captacionGateway, bus),
  pagarCuota: new PagarCuota(creditosRepo, captacionGateway, bus),
  consultar: new ConsultarCredito(creditosRepo),
  listar: new ListarCreditos(creditosRepo),
};

// ---------- Consultas transversales ----------
const libroDiario = new ConsultarLibroDiario(asientos);
const balance = new BalanceComprobacion(asientos);
const trazabilidad = new ConsultarTrazabilidad(registros);
const integridad = new VerificarIntegridad(registros, cadena);

// ---------- Enrutador (equivalente a los adaptadores interfaces/http) ----------
type Q = Record<string, string | undefined>;
interface Ctx {
  params: string[];
  query: Q;
  body: Record<string, any>;
  actor: string;
}
type Handler = (c: Ctx) => unknown;

const rutas: [string, RegExp, Handler, number?][] = [
  // Clientes
  ['GET', /^\/clientes$/, ({ query }) => clientesUC.listar.execute({ tipo: query.tipo as never, ciudad: query.ciudad as never, texto: query.texto })],
  ['GET', /^\/clientes\/([^/]+)$/, ({ params }) => clientesUC.consultar.execute(params[0]!)],
  [
    'POST',
    /^\/clientes$/,
    ({ body: b, actor }) =>
      clientesUC.registrar.execute({
        tipo: b.tipo,
        tipoDocumento: b.tipoDocumento,
        numeroDocumento: String(b.numeroDocumento ?? ''),
        nombre: b.nombre,
        email: b.email,
        telefono: b.telefono,
        ciudad: b.ciudad,
        ingresosMensuales: Number(b.ingresosMensuales ?? 0),
        actor,
      }),
    201,
  ],
  ['PATCH', /^\/clientes\/([^/]+)$/, ({ params, body, actor }) => clientesUC.actualizar.execute({ id: params[0]!, datos: body, actor })],
  ['POST', /^\/clientes\/([^/]+)\/kyc$/, ({ params, actor }) => clientesUC.verificarKyc.execute({ id: params[0]!, actor })],
  // Captación
  ['GET', /^\/cuentas$/, ({ query }) => captacionUC.listarCuentas.execute({ clienteId: query.clienteId })],
  ['POST', /^\/cuentas\/transferencias$/, ({ body: b, actor }) => captacionUC.transferir.execute({ cuentaOrigenId: b.cuentaOrigenId, cuentaDestinoId: b.cuentaDestinoId, monto: Number(b.monto), actor }), 201],
  ['POST', /^\/cuentas\/procesos\/liquidar-intereses$/, ({ body, actor }) => captacionUC.liquidarIntereses.execute({ dias: Number(body.dias ?? 30), actor })],
  ['GET', /^\/cuentas\/([^/]+)$/, ({ params }) => captacionUC.consultarCuenta.execute(params[0]!)],
  ['POST', /^\/cuentas$/, ({ body: b, actor }) => captacionUC.abrirCuenta.execute({ clienteId: b.clienteId, tipo: b.tipo, montoInicial: Number(b.montoInicial ?? 0), actor }), 201],
  ['POST', /^\/cuentas\/([^/]+)\/depositos$/, ({ params, body: b, actor }) => captacionUC.depositar.execute({ cuentaId: params[0]!, monto: Number(b.monto), canal: b.canal, descripcion: b.descripcion, actor }), 201],
  ['POST', /^\/cuentas\/([^/]+)\/retiros$/, ({ params, body: b, actor }) => captacionUC.retirar.execute({ cuentaId: params[0]!, monto: Number(b.monto), canal: b.canal, descripcion: b.descripcion, actor }), 201],
  ['GET', /^\/cdts$/, ({ query }) => captacionUC.listarCdts.execute({ clienteId: query.clienteId })],
  ['POST', /^\/cdts\/simulacion$/, ({ body }) => captacionUC.simularCdt.execute({ monto: Number(body.monto), plazoDias: Number(body.plazoDias) })],
  ['POST', /^\/cdts$/, ({ body: b, actor }) => captacionUC.constituirCdt.execute({ cuentaOrigenId: b.cuentaOrigenId, monto: Number(b.monto), plazoDias: Number(b.plazoDias), actor }), 201],
  ['POST', /^\/cdts\/([^/]+)\/redencion$/, ({ params, body: b, actor }) => captacionUC.redimirCdt.execute({ cdtId: params[0]!, cuentaDestinoId: b.cuentaDestinoId, fechaSimulada: b.fechaSimulada, actor })],
  // Colocación
  ['GET', /^\/creditos\/productos$/, () => PRODUCTOS_CREDITO],
  ['POST', /^\/creditos\/simulacion$/, ({ body: b }) => colocacionUC.simular.execute({ tipo: b.tipo, monto: Number(b.monto), plazoMeses: Number(b.plazoMeses) })],
  ['GET', /^\/creditos$/, ({ query }) => colocacionUC.listar.execute({ clienteId: query.clienteId, estado: query.estado as never })],
  ['GET', /^\/creditos\/([^/]+)$/, ({ params }) => colocacionUC.consultar.execute(params[0]!)],
  ['POST', /^\/creditos$/, ({ body: b, actor }) => colocacionUC.solicitar.execute({ clienteId: b.clienteId, tipo: b.tipo, monto: Number(b.monto), plazoMeses: Number(b.plazoMeses), actor }), 201],
  ['POST', /^\/creditos\/([^/]+)\/evaluacion$/, ({ params, actor }) => colocacionUC.evaluar.execute({ creditoId: params[0]!, actor })],
  ['POST', /^\/creditos\/([^/]+)\/desembolso$/, ({ params, body, actor }) => colocacionUC.desembolsar.execute({ creditoId: params[0]!, cuentaId: body.cuentaId, actor })],
  ['POST', /^\/creditos\/([^/]+)\/pagos$/, ({ params, body, actor }) => colocacionUC.pagarCuota.execute({ creditoId: params[0]!, cuentaId: body.cuentaId || undefined, actor }), 201],
  // Riesgos
  [
    'POST',
    /^\/riesgos\/scoring$/,
    ({ body: b }) =>
      scoring.execute({
        clienteId: b.clienteId,
        tipoCredito: b.tipoCredito,
        monto: Number(b.monto),
        plazoMeses: Number(b.plazoMeses),
        cuotaMensual: Number(b.cuotaMensual),
        ingresosMensuales: Number(b.ingresosMensuales),
      }),
  ],
  ['POST', /^\/riesgos\/aml\/screening$/, ({ body }) => screening.execute(body as never)],
  ['GET', /^\/riesgos\/alertas$/, ({ query }) => alertas.listar({ estado: query.estado, clienteId: query.clienteId })],
  ['POST', /^\/riesgos\/alertas\/([^/]+)\/cierre$/, ({ params, body, actor }) => alertas.cerrar({ id: params[0]!, actor, observacion: body.observacion })],
  ['GET', /^\/riesgos\/indicadores$/, () => alertas.indicadores()],
  // Contabilidad
  ['GET', /^\/contabilidad\/plan-cuentas$/, () => Object.values(PLAN_CUENTAS)],
  ['GET', /^\/contabilidad\/asientos$/, () => libroDiario.execute()],
  ['GET', /^\/contabilidad\/balance$/, () => balance.execute()],
  // Auditoría
  [
    'GET',
    /^\/auditoria\/registros$/,
    ({ query: q }) =>
      trazabilidad.execute({ aggregateId: q.aggregateId, tipo: q.tipo, actor: q.actor, servicio: q.servicio, limite: q.limite ? Number(q.limite) : undefined }),
  ],
  ['GET', /^\/auditoria\/integridad$/, () => integridad.execute()],
  // Bus de eventos
  ['GET', /^\/eventos$/, ({ query }) => bus.log.filter((r) => !query.tipo || r.evento.type === query.tipo).slice(-Number(query.limite ?? 50)).reverse()],
];

const STATUS: Record<DomainErrorCode, number> = { VALIDATION_ERROR: 400, NOT_FOUND: 404, CONFLICT: 409, BUSINESS_RULE: 422, UPSTREAM_ERROR: 502 };

export interface DemoResponse {
  status: number;
  data: unknown;
}

/** Punto de entrada: equivale a una petición al API Gateway (/api + path). */
export async function demoRequest(method: string, pathConQuery: string, body: unknown, headers: { role: string; actor: string }): Promise<DemoResponse> {
  await listo;
  return procesar(method, pathConQuery, body, headers);
}

async function procesar(method: string, pathConQuery: string, body: unknown, headers: { role: string; actor: string }): Promise<DemoResponse> {
  const [path = '', qs = ''] = pathConQuery.split('?');
  const query = Object.fromEntries(new URLSearchParams(qs)) as Q;

  if (path === '/health') {
    const servicios = ['clientes', 'captacion', 'colocacion', 'riesgos', 'contabilidad', 'auditoria', 'event-broker'].map((servicio) => ({ servicio, estado: 'UP', latenciaMs: 0 }));
    return { status: 200, data: { estado: 'UP', modo: 'demo-navegador', servicios } };
  }
  if (path === '/rutas') return { status: 200, data: RUTAS.map(({ prefijo, servicio }) => ({ prefijo, servicio })) };

  const ruta = resolverRuta(`/api${path}`);
  if (!ruta) return error(404, 'NOT_FOUND', `No hay servicio para /api${path}`);
  if (!headers.role) return error(401, 'UNAUTHENTICATED', 'Debe indicar el rol del usuario (x-role)');
  if (!autorizado(ruta, method, headers.role)) {
    return error(403, 'FORBIDDEN', `El rol ${headers.role} no puede ejecutar ${method} sobre ${ruta.prefijo}`);
  }

  for (const [m, patron, handler, exito] of rutas) {
    if (m !== method) continue;
    const match = patron.exec(path);
    if (!match) continue;
    try {
      const resultado = await handler({ params: match.slice(1).map(decodeURIComponent), query, body: (body ?? {}) as Record<string, any>, actor: headers.actor || 'anonimo' });
      // Serializa como lo haría HTTP, para que la UI no comparta referencias con el dominio.
      return { status: exito ?? 200, data: JSON.parse(JSON.stringify(resultado ?? null)) };
    } catch (e) {
      if (e instanceof DomainError) return error(STATUS[e.code] ?? 422, e.code, e.message);
      console.error(e);
      return error(500, 'INTERNAL_ERROR', 'Error interno del servidor');
    }
  }
  return error(404, 'NOT_FOUND', 'Ruta no encontrada');
}

function error(status: number, code: string, message: string): DemoResponse {
  return { status, data: { error: { code, message } } };
}

// Datos de demostración precargados (mismo escenario que scripts/seed.mjs).
import { sembrarDatosDemo } from './seed';
const listo: Promise<void> = sembrarDatosDemo(async (method, path, body, role, actor) => {
  const r = await procesar(method, path, body, { role, actor });
  if (r.status >= 400) throw new Error(`${method} ${path} → ${r.status}: ${(r.data as any)?.error?.message}`);
  return r.data as any;
}).catch((e) => console.error('[demo] error cargando datos demo', e));
