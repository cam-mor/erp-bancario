import { InMemoryRepository } from '@erp/shared';
import type { Asiento } from '../domain/asiento';
import type { AsientoRepository } from '../application/use-cases';

export class InMemoryAsientoRepository extends InMemoryRepository<Asiento> implements AsientoRepository {
  private readonly eventos = new Set<string>();
  private secuencia = 0;

  async guardar(asiento: Asiento): Promise<void> {
    this.eventos.add(asiento.toJSON().eventoOrigen.id);
    await this.save(asiento);
  }
  listar(): Promise<Asiento[]> {
    return this.findAll();
  }
  async existeEvento(eventoId: string): Promise<boolean> {
    return this.eventos.has(eventoId);
  }
  async siguienteNumero(): Promise<number> {
    return ++this.secuencia;
  }
}
