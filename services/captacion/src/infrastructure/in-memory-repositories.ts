import { InMemoryRepository } from '@erp/shared';
import type { Cdt } from '../domain/cdt';
import type { Cuenta, TipoCuenta } from '../domain/cuenta';
import type { CdtRepository, CuentaRepository } from '../domain/repositories';

export class InMemoryCuentaRepository extends InMemoryRepository<Cuenta> implements CuentaRepository {
  private secuencia = 100000;

  guardar(cuenta: Cuenta): Promise<void> {
    return this.save(cuenta);
  }
  buscarPorId(id: string): Promise<Cuenta | null> {
    return this.findById(id);
  }
  listar(filtro: { clienteId?: string } = {}): Promise<Cuenta[]> {
    return this.findAll((c) => !filtro.clienteId || c.clienteId === filtro.clienteId);
  }
  async siguienteNumero(tipo: TipoCuenta): Promise<string> {
    // Prefijo 40 = ahorro, 60 = corriente (formato del prototipo).
    return `${tipo === 'AHORRO' ? '40' : '60'}-${++this.secuencia}`;
  }
}

export class InMemoryCdtRepository extends InMemoryRepository<Cdt> implements CdtRepository {
  private secuencia = 5000;

  guardar(cdt: Cdt): Promise<void> {
    return this.save(cdt);
  }
  buscarPorId(id: string): Promise<Cdt | null> {
    return this.findById(id);
  }
  listar(filtro: { clienteId?: string } = {}): Promise<Cdt[]> {
    return this.findAll((c) => !filtro.clienteId || c.clienteId === filtro.clienteId);
  }
  async siguienteNumero(): Promise<string> {
    return `CDT-${++this.secuencia}`;
  }
}
