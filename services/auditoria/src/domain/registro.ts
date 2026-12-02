import type { DomainEvent } from '@erp/shared';

export interface Hasher {
  hash(contenido: string): string;
}

export interface RegistroAuditoria {
  secuencia: number;
  eventoId: string;
  tipo: string;
  servicio: string;
  aggregateId: string;
  actor: string;
  fechaEvento: string;
  fechaRegistro: string;
  payload: Record<string, unknown>;
  hashAnterior: string;
  hash: string;
}

export const HASH_GENESIS = '0'.repeat(64);

function contenidoCanonico(r: Omit<RegistroAuditoria, 'hash'>): string {
  return JSON.stringify([r.secuencia, r.eventoId, r.tipo, r.servicio, r.aggregateId, r.actor, r.fechaEvento, r.payload, r.hashAnterior]);
}

/**
 * Bitácora de auditoría encadenada (append-only): cada registro incluye el
 * hash del anterior, de modo que cualquier alteración posterior rompe la
 * cadena y es detectable por el auditor interno.
 */
export class CadenaAuditoria {
  constructor(private readonly hasher: Hasher) {}

  crearRegistro(evento: DomainEvent, anterior: RegistroAuditoria | null): RegistroAuditoria {
    const base: Omit<RegistroAuditoria, 'hash'> = {
      secuencia: (anterior?.secuencia ?? 0) + 1,
      eventoId: evento.id,
      tipo: evento.type,
      servicio: evento.source,
      aggregateId: evento.aggregateId,
      actor: evento.actor,
      fechaEvento: evento.occurredAt,
      fechaRegistro: new Date().toISOString(),
      payload: evento.payload as Record<string, unknown>,
      hashAnterior: anterior?.hash ?? HASH_GENESIS,
    };
    return { ...base, hash: this.hasher.hash(contenidoCanonico(base)) };
  }

  verificar(registros: RegistroAuditoria[]): { integra: boolean; registrosVerificados: number; primerRegistroInvalido?: number } {
    let hashAnterior = HASH_GENESIS;
    for (const r of registros) {
      const { hash, ...base } = r;
      if (r.hashAnterior !== hashAnterior || this.hasher.hash(contenidoCanonico(base)) !== hash) {
        return { integra: false, registrosVerificados: registros.length, primerRegistroInvalido: r.secuencia };
      }
      hashAnterior = hash;
    }
    return { integra: true, registrosVerificados: registros.length };
  }
}
