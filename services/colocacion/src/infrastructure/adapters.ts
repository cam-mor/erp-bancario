import { InMemoryRepository, httpJson } from '@erp/shared';
import type { Credito, EstadoCredito } from '../domain/credito';
import type { CreditoRepository } from '../domain/credito-repository';
import type {
  CaptacionGateway,
  ClienteResumen,
  ClientesGateway,
  CuentaResumen,
  ResultadoScoring,
  RiesgosGateway,
} from '../application/ports';

export class InMemoryCreditoRepository extends InMemoryRepository<Credito> implements CreditoRepository {
  private secuencia = 70000;

  guardar(credito: Credito): Promise<void> {
    return this.save(credito);
  }
  buscarPorId(id: string): Promise<Credito | null> {
    return this.findById(id);
  }
  listar(filtro: { clienteId?: string; estado?: EstadoCredito } = {}): Promise<Credito[]> {
    return this.findAll((c) => (!filtro.clienteId || c.clienteId === filtro.clienteId) && (!filtro.estado || c.estado === filtro.estado));
  }
  async siguienteNumero(): Promise<string> {
    return `CR-${++this.secuencia}`;
  }
}

export class HttpClientesGateway implements ClientesGateway {
  constructor(private readonly baseUrl: string) {}
  obtener(clienteId: string): Promise<ClienteResumen> {
    return httpJson<ClienteResumen>(`${this.baseUrl}/clientes/${encodeURIComponent(clienteId)}`);
  }
}

export class HttpRiesgosGateway implements RiesgosGateway {
  constructor(private readonly baseUrl: string) {}
  scoring(input: Parameters<RiesgosGateway['scoring']>[0]): Promise<ResultadoScoring> {
    return httpJson<ResultadoScoring>(`${this.baseUrl}/riesgos/scoring`, { method: 'POST', body: input });
  }
}

export class HttpCaptacionGateway implements CaptacionGateway {
  constructor(private readonly baseUrl: string) {}
  obtenerCuenta(cuentaId: string): Promise<CuentaResumen> {
    return httpJson<CuentaResumen>(`${this.baseUrl}/cuentas/${encodeURIComponent(cuentaId)}`);
  }
  async acreditarDesembolso(cuentaId: string, monto: number, referencia: string): Promise<void> {
    await httpJson(`${this.baseUrl}/internal/cuentas/${encodeURIComponent(cuentaId)}/desembolsos`, { method: 'POST', body: { monto, referencia } });
  }
  async debitarPago(cuentaId: string, monto: number, referencia: string): Promise<void> {
    await httpJson(`${this.baseUrl}/internal/cuentas/${encodeURIComponent(cuentaId)}/debitos-credito`, { method: 'POST', body: { monto, referencia } });
  }
}
