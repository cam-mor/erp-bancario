import { randomUUID } from 'node:crypto';
import { round2, type DomainEvent } from '@erp/shared';
import { Asiento } from '../domain/asiento';
import { PLAN_CUENTAS } from '../domain/plan-cuentas';
import { asientoParaEvento } from '../domain/reglas-contables';

export interface AsientoRepository {
  guardar(asiento: Asiento): Promise<void>;
  listar(): Promise<Asiento[]>;
  existeEvento(eventoId: string): Promise<boolean>;
  siguienteNumero(): Promise<number>;
}

/** UC-012 Contabilización automática de los eventos de negocio (idempotente). */
export class ContabilizarEvento {
  constructor(private readonly repo: AsientoRepository) {}

  async execute(evento: DomainEvent) {
    if (await this.repo.existeEvento(evento.id)) return { contabilizado: false, motivo: 'Evento ya procesado' };
    const draft = asientoParaEvento(evento);
    if (!draft) return { contabilizado: false, motivo: 'Evento sin impacto contable' };

    const asiento = Asiento.crear({
      id: randomUUID(),
      numero: await this.repo.siguienteNumero(),
      fecha: evento.occurredAt,
      descripcion: draft.descripcion,
      eventoOrigen: { id: evento.id, tipo: evento.type, servicio: evento.source, aggregateId: evento.aggregateId },
      partidas: draft.partidas,
    });
    await this.repo.guardar(asiento);
    return { contabilizado: true, asiento: asiento.toJSON() };
  }
}

export class ConsultarLibroDiario {
  constructor(private readonly repo: AsientoRepository) {}
  async execute() {
    return (await this.repo.listar()).map((a) => a.toJSON()).sort((a, b) => b.numero - a.numero);
  }
}

/** Balance de comprobación: saldos por cuenta y verificación de cuadre. */
export class BalanceComprobacion {
  constructor(private readonly repo: AsientoRepository) {}

  async execute() {
    const acumulado = new Map<string, { debito: number; credito: number }>();
    for (const asiento of await this.repo.listar()) {
      for (const p of asiento.partidas) {
        const a = acumulado.get(p.cuenta) ?? { debito: 0, credito: 0 };
        a.debito += p.debito;
        a.credito += p.credito;
        acumulado.set(p.cuenta, a);
      }
    }
    const cuentas = [...acumulado.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([codigo, m]) => {
        const c = PLAN_CUENTAS[codigo]!;
        const saldo = c.naturaleza === 'DEBITO' ? m.debito - m.credito : m.credito - m.debito;
        return { codigo, nombre: c.nombre, clase: c.clase, debitos: round2(m.debito), creditos: round2(m.credito), saldo: round2(saldo) };
      });
    const totalDebitos = round2(cuentas.reduce((s, c) => s + c.debitos, 0));
    const totalCreditos = round2(cuentas.reduce((s, c) => s + c.creditos, 0));
    const porClase = (clase: string) => round2(cuentas.filter((c) => c.clase === clase).reduce((s, c) => s + c.saldo, 0));
    return {
      cuentas,
      totalDebitos,
      totalCreditos,
      cuadrado: totalDebitos === totalCreditos,
      resumen: {
        activos: porClase('ACTIVO'),
        pasivos: porClase('PASIVO'),
        ingresos: porClase('INGRESO'),
        gastos: porClase('GASTO'),
        utilidad: round2(porClase('INGRESO') - porClase('GASTO')),
      },
    };
  }
}
