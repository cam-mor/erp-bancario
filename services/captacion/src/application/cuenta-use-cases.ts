import { BusinessRuleError, NotFoundError, ValidationError, createEvent, type EventPublisher } from '@erp/shared';
import { Cuenta, type TipoCuenta } from '../domain/cuenta';
import type { CuentaRepository } from '../domain/repositories';
import type { ClientesGateway, GeneradorId } from './ports';

const SOURCE = 'captacion';

async function cargarCuenta(repo: CuentaRepository, id: string): Promise<Cuenta> {
  const cuenta = await repo.buscarPorId(id);
  if (!cuenta) throw new NotFoundError('Cuenta', id);
  return cuenta;
}

/** UC-002 / UC-003 Abrir cuenta de ahorro o corriente. */
export class AbrirCuenta {
  constructor(
    private readonly repo: CuentaRepository,
    private readonly clientes: ClientesGateway,
    private readonly events: EventPublisher,
    private readonly ids: GeneradorId,
  ) {}

  async execute(input: { clienteId: string; tipo: TipoCuenta; montoInicial: number; actor: string }) {
    const cliente = await this.clientes.obtener(input.clienteId);
    if (cliente.estadoKyc !== 'APROBADO') {
      throw new BusinessRuleError(`El cliente ${cliente.nombre} no tiene KYC aprobado (estado: ${cliente.estadoKyc})`);
    }
    const cuenta = Cuenta.abrir({
      id: this.ids.nuevo(),
      numero: await this.repo.siguienteNumero(input.tipo),
      clienteId: input.clienteId,
      tipo: input.tipo,
      montoInicial: input.montoInicial,
    });
    await this.repo.guardar(cuenta);
    await this.events.publish(
      createEvent({
        source: SOURCE,
        type: 'CuentaAbierta',
        aggregateId: cuenta.id,
        actor: input.actor,
        payload: {
          cuentaId: cuenta.id,
          numero: cuenta.numero,
          clienteId: cuenta.clienteId,
          tipoCuenta: cuenta.tipo,
          montoInicial: input.montoInicial,
        },
      }),
    );
    return cuenta.resumen();
  }
}

/** UC-010 Depósito en efectivo por caja u otro canal. */
export class Depositar {
  constructor(
    private readonly repo: CuentaRepository,
    private readonly events: EventPublisher,
  ) {}

  async execute(input: { cuentaId: string; monto: number; descripcion?: string; canal?: string; actor: string }) {
    const cuenta = await cargarCuenta(this.repo, input.cuentaId);
    const mov = cuenta.acreditar(input.monto, 'DEPOSITO', input.descripcion ?? `Depósito por ${input.canal ?? 'OFICINA'}`);
    await this.repo.guardar(cuenta);
    await this.events.publish(
      createEvent({
        source: SOURCE,
        type: 'DepositoRealizado',
        aggregateId: cuenta.id,
        actor: input.actor,
        payload: {
          cuentaId: cuenta.id,
          clienteId: cuenta.clienteId,
          tipoCuenta: cuenta.tipo,
          tipoMovimiento: mov.tipo,
          monto: mov.monto,
          canal: input.canal ?? 'OFICINA',
        },
      }),
    );
    return { cuenta: cuenta.resumen(), movimiento: mov };
  }
}

/** UC-010 Retiro de efectivo. */
export class Retirar {
  constructor(
    private readonly repo: CuentaRepository,
    private readonly events: EventPublisher,
  ) {}

  async execute(input: { cuentaId: string; monto: number; descripcion?: string; canal?: string; actor: string }) {
    const cuenta = await cargarCuenta(this.repo, input.cuentaId);
    const { movimiento, gmf } = cuenta.debitar(input.monto, 'RETIRO', input.descripcion ?? `Retiro por ${input.canal ?? 'OFICINA'}`);
    await this.repo.guardar(cuenta);
    await this.events.publish(
      createEvent({
        source: SOURCE,
        type: 'RetiroRealizado',
        aggregateId: cuenta.id,
        actor: input.actor,
        payload: {
          cuentaId: cuenta.id,
          clienteId: cuenta.clienteId,
          tipoCuenta: cuenta.tipo,
          tipoMovimiento: movimiento.tipo,
          monto: movimiento.monto,
          gmf,
          canal: input.canal ?? 'OFICINA',
        },
      }),
    );
    return { cuenta: cuenta.resumen(), movimiento, gmf };
  }
}

/** UC-010 Transferencia entre cuentas del banco. */
export class Transferir {
  constructor(
    private readonly repo: CuentaRepository,
    private readonly events: EventPublisher,
  ) {}

  async execute(input: { cuentaOrigenId: string; cuentaDestinoId: string; monto: number; actor: string }) {
    if (input.cuentaOrigenId === input.cuentaDestinoId) throw new ValidationError('Las cuentas origen y destino deben ser distintas');
    const origen = await cargarCuenta(this.repo, input.cuentaOrigenId);
    const destino = await cargarCuenta(this.repo, input.cuentaDestinoId);
    if (destino.estado !== 'ACTIVA') throw new BusinessRuleError(`La cuenta destino ${destino.numero} no está activa`);

    const { gmf } = origen.debitar(input.monto, 'TRANSFERENCIA_ENVIADA', `Transferencia a ${destino.numero}`);
    destino.acreditar(input.monto, 'TRANSFERENCIA_RECIBIDA', `Transferencia desde ${origen.numero}`);
    await this.repo.guardar(origen);
    await this.repo.guardar(destino);
    await this.events.publish(
      createEvent({
        source: SOURCE,
        type: 'TransferenciaRealizada',
        aggregateId: origen.id,
        actor: input.actor,
        payload: {
          cuentaOrigenId: origen.id,
          cuentaDestinoId: destino.id,
          clienteId: origen.clienteId,
          tipoCuentaOrigen: origen.tipo,
          tipoCuentaDestino: destino.tipo,
          monto: input.monto,
          gmf,
        },
      }),
    );
    return { origen: origen.resumen(), destino: destino.resumen(), gmf };
  }
}

/** UC-005 Consultar saldos y movimientos. */
export class ConsultarCuenta {
  constructor(private readonly repo: CuentaRepository) {}

  async execute(cuentaId: string) {
    const cuenta = await cargarCuenta(this.repo, cuentaId);
    return { ...cuenta.resumen(), movimientos: [...cuenta.toJSON().movimientos].reverse() };
  }
}

export class ListarCuentas {
  constructor(private readonly repo: CuentaRepository) {}

  async execute(filtro: { clienteId?: string }) {
    return (await this.repo.listar(filtro)).map((c) => c.resumen());
  }
}

/** Proceso batch: liquidación de intereses de cuentas de ahorro. */
export class LiquidarIntereses {
  constructor(
    private readonly repo: CuentaRepository,
    private readonly events: EventPublisher,
  ) {}

  async execute(input: { dias: number; actor: string }) {
    const cuentas = await this.repo.listar();
    const resultado: { cuentaId: string; numero: string; interes: number }[] = [];
    for (const cuenta of cuentas) {
      const interes = cuenta.liquidarIntereses(input.dias);
      if (interes <= 0) continue;
      await this.repo.guardar(cuenta);
      resultado.push({ cuentaId: cuenta.id, numero: cuenta.numero, interes });
      await this.events.publish(
        createEvent({
          source: SOURCE,
          type: 'InteresesLiquidados',
          aggregateId: cuenta.id,
          actor: input.actor,
          payload: { cuentaId: cuenta.id, clienteId: cuenta.clienteId, tipoCuenta: cuenta.tipo, monto: interes, dias: input.dias },
        }),
      );
    }
    return { cuentasLiquidadas: resultado.length, total: resultado.reduce((s, r) => s + r.interes, 0), detalle: resultado };
  }
}

/**
 * Operaciones internas invocadas por el dominio de Colocación
 * (desembolsos y débitos automáticos de cuotas). No se exponen en el API Gateway.
 */
export class MovimientoInterno {
  constructor(private readonly repo: CuentaRepository) {}

  async acreditarDesembolso(input: { cuentaId: string; monto: number; referencia: string }) {
    const cuenta = await cargarCuenta(this.repo, input.cuentaId);
    const mov = cuenta.acreditar(input.monto, 'DESEMBOLSO_CREDITO', `Desembolso crédito ${input.referencia}`);
    await this.repo.guardar(cuenta);
    return { cuenta: cuenta.resumen(), movimiento: mov };
  }

  async debitarPagoCredito(input: { cuentaId: string; monto: number; referencia: string }) {
    const cuenta = await cargarCuenta(this.repo, input.cuentaId);
    const { movimiento } = cuenta.debitar(input.monto, 'PAGO_CREDITO', `Pago cuota crédito ${input.referencia}`);
    await this.repo.guardar(cuenta);
    return { cuenta: cuenta.resumen(), movimiento };
  }
}
