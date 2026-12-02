import { randomUUID } from 'node:crypto';
import { NotFoundError, guard, type DomainEvent } from '@erp/shared';
import { Alerta, evaluarEvento } from '../domain/alerta';
import { screening, type EntradaListaRestrictiva } from '../domain/aml';
import { calcularScore } from '../domain/scoring';

export interface AlertaRepository {
  guardar(alerta: Alerta): Promise<void>;
  buscarPorId(id: string): Promise<Alerta | null>;
  listar(filtro?: { estado?: string; clienteId?: string }): Promise<Alerta[]>;
}

export interface ListaRestrictivaRepository {
  todas(): Promise<EntradaListaRestrictiva[]>;
}

/** Scoring de riesgo crediticio solicitado por Colocación. */
export class CalcularScoring {
  constructor(private readonly alertas: AlertaRepository) {}

  async execute(input: {
    clienteId: string;
    tipoCredito: string;
    monto: number;
    plazoMeses: number;
    cuotaMensual: number;
    ingresosMensuales: number;
  }) {
    guard.positive(input.monto, 'monto');
    guard.positive(input.cuotaMensual, 'cuotaMensual');
    const abiertas = (await this.alertas.listar({ clienteId: input.clienteId, estado: 'ABIERTA' })).filter(
      (a) => a.nivel !== 'BAJO',
    ).length;
    return calcularScore({ ...input, alertasAbiertas: abiertas });
  }
}

/** Screening AML para el proceso KYC de Clientes. */
export class ScreeningAml {
  constructor(private readonly listas: ListaRestrictivaRepository) {}

  async execute(input: { numeroDocumento: string; nombre: string }) {
    guard.required(input.numeroDocumento, 'numeroDocumento');
    return screening({ numeroDocumento: String(input.numeroDocumento), nombre: String(input.nombre ?? '') }, await this.listas.todas());
  }
}

/** Monitoreo transaccional: consume eventos del bus y genera alertas. */
export class ProcesarEventoRiesgo {
  constructor(private readonly alertas: AlertaRepository) {}

  async execute(evento: DomainEvent): Promise<number> {
    const drafts = evaluarEvento(evento);
    for (const d of drafts) {
      await this.alertas.guardar(
        new Alerta({
          ...d,
          id: randomUUID(),
          estado: 'ABIERTA',
          fecha: new Date().toISOString(),
          eventoOrigenId: evento.id,
          aggregateId: evento.aggregateId,
        }),
      );
    }
    return drafts.length;
  }
}

export class GestionarAlertas {
  constructor(private readonly alertas: AlertaRepository) {}

  async listar(filtro: { estado?: string; clienteId?: string }) {
    return (await this.alertas.listar(filtro)).map((a) => a.toJSON()).sort((a, b) => b.fecha.localeCompare(a.fecha));
  }

  async cerrar(input: { id: string; actor: string; observacion: string }) {
    const alerta = await this.alertas.buscarPorId(input.id);
    if (!alerta) throw new NotFoundError('Alerta', input.id);
    alerta.cerrar(input.actor, input.observacion || 'Gestionada');
    await this.alertas.guardar(alerta);
    return alerta.toJSON();
  }

  async indicadores() {
    const todas = await this.alertas.listar();
    const abiertas = todas.filter((a) => a.estado === 'ABIERTA');
    return {
      total: todas.length,
      abiertas: abiertas.length,
      porNivel: {
        ALTO: abiertas.filter((a) => a.nivel === 'ALTO').length,
        MEDIO: abiertas.filter((a) => a.nivel === 'MEDIO').length,
        BAJO: abiertas.filter((a) => a.nivel === 'BAJO').length,
      },
    };
  }
}
