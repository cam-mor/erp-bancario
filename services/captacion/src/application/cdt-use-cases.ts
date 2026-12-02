import { BusinessRuleError, NotFoundError, createEvent, type EventPublisher } from '@erp/shared';
import { Cdt } from '../domain/cdt';
import type { CdtRepository, CuentaRepository } from '../domain/repositories';
import type { GeneradorId } from './ports';

const SOURCE = 'captacion';

/** UC-004 Constituir CDT, fondeado desde una cuenta del cliente. */
export class ConstituirCdt {
  constructor(
    private readonly cdts: CdtRepository,
    private readonly cuentas: CuentaRepository,
    private readonly events: EventPublisher,
    private readonly ids: GeneradorId,
  ) {}

  async execute(input: { cuentaOrigenId: string; monto: number; plazoDias: number; actor: string }) {
    const cuenta = await this.cuentas.buscarPorId(input.cuentaOrigenId);
    if (!cuenta) throw new NotFoundError('Cuenta', input.cuentaOrigenId);

    const cdt = Cdt.constituir({
      id: this.ids.nuevo(),
      numero: await this.cdts.siguienteNumero(),
      clienteId: cuenta.clienteId,
      cuentaOrigenId: cuenta.id,
      monto: input.monto,
      plazoDias: input.plazoDias,
    });
    cuenta.debitar(input.monto, 'CONSTITUCION_CDT', `Constitución CDT ${cdt.toJSON().numero}`);
    await this.cuentas.guardar(cuenta);
    await this.cdts.guardar(cdt);
    await this.events.publish(
      createEvent({
        source: SOURCE,
        type: 'CdtConstituido',
        aggregateId: cdt.id,
        actor: input.actor,
        payload: {
          cdtId: cdt.id,
          clienteId: cdt.clienteId,
          cuentaOrigenId: cuenta.id,
          tipoCuentaOrigen: cuenta.tipo,
          monto: input.monto,
          plazoDias: input.plazoDias,
        },
      }),
    );
    return cdt.toJSON();
  }
}

/** UC-004 Redimir CDT al vencimiento: abona capital + intereses netos de retención. */
export class RedimirCdt {
  constructor(
    private readonly cdts: CdtRepository,
    private readonly cuentas: CuentaRepository,
    private readonly events: EventPublisher,
  ) {}

  async execute(input: { cdtId: string; cuentaDestinoId?: string; fechaSimulada?: string; actor: string }) {
    const cdt = await this.cdts.buscarPorId(input.cdtId);
    if (!cdt) throw new NotFoundError('CDT', input.cdtId);
    const cuentaId = input.cuentaDestinoId ?? cdt.toJSON().cuentaOrigenId;
    const cuenta = await this.cuentas.buscarPorId(cuentaId);
    if (!cuenta) throw new NotFoundError('Cuenta', cuentaId);
    if (cuenta.clienteId !== cdt.clienteId) throw new BusinessRuleError('La cuenta destino no pertenece al titular del CDT');

    const fecha = input.fechaSimulada ? new Date(input.fechaSimulada) : new Date();
    const liq = cdt.redimir(fecha);
    cuenta.acreditar(liq.totalAPagar, 'REDENCION_CDT', `Redención CDT ${cdt.toJSON().numero}`);
    await this.cdts.guardar(cdt);
    await this.cuentas.guardar(cuenta);
    await this.events.publish(
      createEvent({
        source: SOURCE,
        type: 'CdtRedimido',
        aggregateId: cdt.id,
        actor: input.actor,
        payload: { cdtId: cdt.id, clienteId: cdt.clienteId, cuentaDestinoId: cuenta.id, tipoCuentaDestino: cuenta.tipo, ...liq },
      }),
    );
    return cdt.toJSON();
  }
}

export class ListarCdts {
  constructor(private readonly cdts: CdtRepository) {}

  async execute(filtro: { clienteId?: string }) {
    return (await this.cdts.listar(filtro)).map((c) => c.toJSON());
  }
}

/** Simulación de CDT sin persistencia (canales digitales). */
export class SimularCdt {
  execute(input: { monto: number; plazoDias: number }) {
    return Cdt.constituir({ id: 'simulacion', numero: '-', clienteId: '-', cuentaOrigenId: '-', ...input }).toJSON();
  }
}
