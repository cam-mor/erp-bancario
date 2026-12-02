import type { Cliente, TipoCliente, Ciudad, TipoDocumento } from './cliente';

export interface FiltroClientes {
  tipo?: TipoCliente;
  ciudad?: Ciudad;
  texto?: string;
}

/** Puerto de persistencia del agregado Cliente. */
export interface ClienteRepository {
  guardar(cliente: Cliente): Promise<void>;
  buscarPorId(id: string): Promise<Cliente | null>;
  buscarPorDocumento(tipoDocumento: TipoDocumento, numero: string): Promise<Cliente | null>;
  listar(filtro?: FiltroClientes): Promise<Cliente[]>;
}
