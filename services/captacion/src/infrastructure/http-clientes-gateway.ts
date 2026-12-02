import { httpJson } from '@erp/shared';
import type { ClienteResumen, ClientesGateway } from '../application/ports';

export class HttpClientesGateway implements ClientesGateway {
  constructor(private readonly baseUrl: string) {}

  obtener(clienteId: string): Promise<ClienteResumen> {
    return httpJson<ClienteResumen>(`${this.baseUrl}/clientes/${encodeURIComponent(clienteId)}`);
  }
}
