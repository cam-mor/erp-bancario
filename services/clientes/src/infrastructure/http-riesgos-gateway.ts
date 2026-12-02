import { httpJson } from '@erp/shared';
import type { ResultadoScreening, RiesgosGateway } from '../application/ports';

export class HttpRiesgosGateway implements RiesgosGateway {
  constructor(private readonly baseUrl: string) {}

  screeningAml(input: { tipoDocumento: string; numeroDocumento: string; nombre: string }): Promise<ResultadoScreening> {
    return httpJson<ResultadoScreening>(`${this.baseUrl}/riesgos/aml/screening`, { method: 'POST', body: input });
  }
}
