import { createHash } from 'node:crypto';
import type { Hasher, RegistroAuditoria } from '../domain/registro';
import type { RegistroRepository } from '../application/use-cases';

export class Sha256Hasher implements Hasher {
  hash(contenido: string): string {
    return createHash('sha256').update(contenido).digest('hex');
  }
}

/**
 * Almacenamiento append-only en memoria. En la nube: Amazon QLDB / S3 con
 * Object Lock (WORM) para evidencias de auditoría.
 */
export class InMemoryRegistroRepository implements RegistroRepository {
  private readonly registros: RegistroAuditoria[] = [];
  private readonly eventos = new Set<string>();

  async agregar(registro: RegistroAuditoria): Promise<void> {
    this.registros.push(registro);
    this.eventos.add(registro.eventoId);
  }
  async ultimo(): Promise<RegistroAuditoria | null> {
    return this.registros.at(-1) ?? null;
  }
  async todos(): Promise<RegistroAuditoria[]> {
    return [...this.registros];
  }
  async existeEvento(eventoId: string): Promise<boolean> {
    return this.eventos.has(eventoId);
  }
}
