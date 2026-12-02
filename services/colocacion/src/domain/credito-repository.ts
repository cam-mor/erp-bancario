import type { Credito, EstadoCredito } from './credito';

export interface CreditoRepository {
  guardar(credito: Credito): Promise<void>;
  buscarPorId(id: string): Promise<Credito | null>;
  listar(filtro?: { clienteId?: string; estado?: EstadoCredito }): Promise<Credito[]>;
  siguienteNumero(): Promise<string>;
}
