import type { Cdt } from './cdt';
import type { Cuenta } from './cuenta';

export interface CuentaRepository {
  guardar(cuenta: Cuenta): Promise<void>;
  buscarPorId(id: string): Promise<Cuenta | null>;
  listar(filtro?: { clienteId?: string }): Promise<Cuenta[]>;
  siguienteNumero(tipo: Cuenta['tipo']): Promise<string>;
}

export interface CdtRepository {
  guardar(cdt: Cdt): Promise<void>;
  buscarPorId(id: string): Promise<Cdt | null>;
  listar(filtro?: { clienteId?: string }): Promise<Cdt[]>;
  siguienteNumero(): Promise<string>;
}
