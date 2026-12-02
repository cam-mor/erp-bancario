import { InMemoryRepository } from '@erp/shared';
import type { Cliente, TipoDocumento } from '../domain/cliente';
import type { ClienteRepository, FiltroClientes } from '../domain/cliente-repository';

export class InMemoryClienteRepository extends InMemoryRepository<Cliente> implements ClienteRepository {
  guardar(cliente: Cliente): Promise<void> {
    return this.save(cliente);
  }

  buscarPorId(id: string): Promise<Cliente | null> {
    return this.findById(id);
  }

  async buscarPorDocumento(tipoDocumento: TipoDocumento, numero: string): Promise<Cliente | null> {
    const [match] = await this.findAll((c) => c.tipoDocumento === tipoDocumento && c.numeroDocumento === numero);
    return match ?? null;
  }

  listar(filtro: FiltroClientes = {}): Promise<Cliente[]> {
    const texto = filtro.texto?.toLowerCase();
    return this.findAll(
      (c) =>
        (!filtro.tipo || c.tipo === filtro.tipo) &&
        (!filtro.ciudad || c.ciudad === filtro.ciudad) &&
        (!texto || c.nombre.toLowerCase().includes(texto) || c.numeroDocumento.includes(texto)),
    );
  }
}
