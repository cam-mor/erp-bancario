import { BusinessRuleError, NotFoundError, createEvent, type EventPublisher } from '@erp/shared';
import { generarPlanPagos, cuotaFija } from '../domain/amortizacion';
import { Credito, type EstadoCredito } from '../domain/credito';
import type { CreditoRepository } from '../domain/credito-repository';
import { PRODUCTOS_CREDITO, type TipoCredito } from '../domain/productos';
import type { CaptacionGateway, ClientesGateway, GeneradorId, RiesgosGateway } from './ports';

const SOURCE = 'colocacion';

async function cargar(repo: CreditoRepository, id: string): Promise<Credito> {
  const credito = await repo.buscarPorId(id);
  if (!credito) throw new NotFoundError('Crédito', id);
  return credito;
}

/** Simulador de crédito (canales digitales), sin persistencia. */
export class SimularCredito {
  execute(input: { tipo: TipoCredito; monto: number; plazoMeses: number }) {
    Credito.validarCondiciones(input.tipo, input.monto, input.plazoMeses);
    const { tasaEA, nombre } = PRODUCTOS_CREDITO[input.tipo];
    const plan = generarPlanPagos(input.monto, tasaEA, input.plazoMeses);
    return {
      producto: nombre,
      ...input,
      tasaEA,
      cuotaMensual: cuotaFija(input.monto, tasaEA, input.plazoMeses),
      totalIntereses: plan.reduce((s, c) => s + c.interes, 0),
      planPagos: plan,
    };
  }
}

/** UC-006 Solicitar crédito. */
export class SolicitarCredito {
  constructor(
    private readonly repo: CreditoRepository,
    private readonly clientes: ClientesGateway,
    private readonly events: EventPublisher,
    private readonly ids: GeneradorId,
  ) {}

  async execute(input: { clienteId: string; tipo: TipoCredito; monto: number; plazoMeses: number; actor: string }) {
    const cliente = await this.clientes.obtener(input.clienteId);
    if (cliente.estadoKyc !== 'APROBADO') throw new BusinessRuleError(`El cliente ${cliente.nombre} no tiene KYC aprobado`);

    const credito = Credito.solicitar({
      id: this.ids.nuevo(),
      numero: await this.repo.siguienteNumero(),
      clienteId: cliente.id,
      tipo: input.tipo,
      monto: input.monto,
      plazoMeses: input.plazoMeses,
      ingresosMensuales: cliente.ingresosMensuales,
    });
    await this.repo.guardar(credito);
    await this.events.publish(
      createEvent({
        source: SOURCE,
        type: 'CreditoSolicitado',
        aggregateId: credito.id,
        actor: input.actor,
        payload: { creditoId: credito.id, clienteId: credito.clienteId, tipo: credito.tipo, monto: credito.monto, plazoMeses: input.plazoMeses },
      }),
    );
    return credito.resumen();
  }
}

/** UC-007 Evaluar y aprobar crédito (scoring de Riesgos + política de crédito). */
export class EvaluarCredito {
  constructor(
    private readonly repo: CreditoRepository,
    private readonly riesgos: RiesgosGateway,
    private readonly events: EventPublisher,
  ) {}

  async execute(input: { creditoId: string; actor: string }) {
    const credito = await cargar(this.repo, input.creditoId);
    const scoring = await this.riesgos.scoring({
      clienteId: credito.clienteId,
      tipoCredito: credito.tipo,
      monto: credito.monto,
      plazoMeses: credito.plazoMeses,
      cuotaMensual: credito.cuotaMensual,
      ingresosMensuales: credito.ingresosMensuales,
    });
    const evaluacion = credito.evaluar(scoring, input.actor);
    await this.repo.guardar(credito);
    await this.events.publish(
      createEvent({
        source: SOURCE,
        type: evaluacion.decision === 'APROBADO' ? 'CreditoAprobado' : 'CreditoRechazado',
        aggregateId: credito.id,
        actor: input.actor,
        payload: { creditoId: credito.id, clienteId: credito.clienteId, score: evaluacion.score, motivos: evaluacion.motivos },
      }),
    );
    return { ...credito.resumen(), factoresRiesgo: scoring.factores };
  }
}

/** UC-008 Desembolsar crédito en una cuenta del cliente. */
export class DesembolsarCredito {
  constructor(
    private readonly repo: CreditoRepository,
    private readonly captacion: CaptacionGateway,
    private readonly events: EventPublisher,
  ) {}

  async execute(input: { creditoId: string; cuentaId: string; actor: string }) {
    const credito = await cargar(this.repo, input.creditoId);
    const cuenta = await this.captacion.obtenerCuenta(input.cuentaId);
    if (cuenta.clienteId !== credito.clienteId) throw new BusinessRuleError('La cuenta de desembolso no pertenece al titular del crédito');

    credito.desembolsar(cuenta.id);
    await this.captacion.acreditarDesembolso(cuenta.id, credito.monto, credito.numero);
    await this.repo.guardar(credito);
    await this.events.publish(
      createEvent({
        source: SOURCE,
        type: 'CreditoDesembolsado',
        aggregateId: credito.id,
        actor: input.actor,
        payload: {
          creditoId: credito.id,
          clienteId: credito.clienteId,
          tipo: credito.tipo,
          monto: credito.monto,
          cuentaId: cuenta.id,
          tipoCuenta: cuenta.tipo,
        },
      }),
    );
    return credito.toJSON();
  }
}

/** UC-009 / UC-010 Pagar cuota: débito a cuenta o pago en caja. */
export class PagarCuota {
  constructor(
    private readonly repo: CreditoRepository,
    private readonly captacion: CaptacionGateway,
    private readonly events: EventPublisher,
  ) {}

  async execute(input: { creditoId: string; cuentaId?: string; actor: string }) {
    const credito = await cargar(this.repo, input.creditoId);
    const pendiente = credito.siguienteCuota();

    let tipoCuenta: string | undefined;
    if (input.cuentaId) {
      const cuenta = await this.captacion.obtenerCuenta(input.cuentaId);
      if (cuenta.clienteId !== credito.clienteId) throw new BusinessRuleError('La cuenta no pertenece al titular del crédito');
      await this.captacion.debitarPago(cuenta.id, pendiente.valorCuota, `${credito.numero}-${pendiente.numero}`);
      tipoCuenta = cuenta.tipo;
    }
    const cuota = credito.pagarCuota();
    await this.repo.guardar(credito);
    await this.events.publish(
      createEvent({
        source: SOURCE,
        type: 'CuotaPagada',
        aggregateId: credito.id,
        actor: input.actor,
        payload: {
          creditoId: credito.id,
          clienteId: credito.clienteId,
          tipo: credito.tipo,
          numeroCuota: cuota.numero,
          valorCuota: cuota.valorCuota,
          interes: cuota.interes,
          abonoCapital: cuota.abonoCapital,
          canal: input.cuentaId ? 'DEBITO_CUENTA' : 'CAJA',
          cuentaId: input.cuentaId,
          tipoCuenta,
        },
      }),
    );
    return { cuota, credito: credito.resumen() };
  }
}

export class ConsultarCredito {
  constructor(private readonly repo: CreditoRepository) {}
  async execute(id: string) {
    return (await cargar(this.repo, id)).toJSON();
  }
}

/** UC-011 Cartera: listado con filtros por cliente y estado. */
export class ListarCreditos {
  constructor(private readonly repo: CreditoRepository) {}
  async execute(filtro: { clienteId?: string; estado?: EstadoCredito }) {
    return (await this.repo.listar(filtro)).map((c) => c.resumen());
  }
}
