import { InMemoryRepository } from '@erp/shared';
import type { Alerta } from '../domain/alerta';
import type { EntradaListaRestrictiva } from '../domain/aml';
import type { AlertaRepository, ListaRestrictivaRepository } from '../application/use-cases';

export class InMemoryAlertaRepository extends InMemoryRepository<Alerta> implements AlertaRepository {
  guardar(alerta: Alerta): Promise<void> {
    return this.save(alerta);
  }
  buscarPorId(id: string): Promise<Alerta | null> {
    return this.findById(id);
  }
  listar(filtro: { estado?: string; clienteId?: string } = {}): Promise<Alerta[]> {
    return this.findAll((a) => (!filtro.estado || a.estado === filtro.estado) && (!filtro.clienteId || a.clienteId === filtro.clienteId));
  }
}

/** Lista restrictiva simulada (datos ficticios para el prototipo). */
export class StaticListaRestrictivaRepository implements ListaRestrictivaRepository {
  private readonly entradas: EntradaListaRestrictiva[] = [
    { numeroDocumento: '99999999', nombre: 'Persona Sancionada Demo', lista: 'ONU (simulada)' },
    { numeroDocumento: '88888888', nombre: 'Empresa Fachada Demo SAS', lista: 'OFAC (simulada)' },
    { numeroDocumento: '77777777', nombre: 'Persona Expuesta Demo', lista: 'PEP (simulada)' },
  ];

  async todas(): Promise<EntradaListaRestrictiva[]> {
    return this.entradas;
  }
}
