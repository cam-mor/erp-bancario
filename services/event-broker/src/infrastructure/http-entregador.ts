import type { DomainEvent } from '@erp/shared';
import type { Entrega, Entregador, Suscriptor } from '../domain/broker';

/** Entrega HTTP con reintentos y backoff exponencial (at-least-once). */
export class HttpEntregador implements Entregador {
  constructor(
    private readonly maxIntentos = 3,
    private readonly backoffMs = 300,
  ) {}

  async entregar(suscriptor: Suscriptor, evento: DomainEvent): Promise<Entrega> {
    let ultimoError = '';
    for (let intento = 1; intento <= this.maxIntentos; intento++) {
      try {
        const res = await fetch(suscriptor.url, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(evento),
        });
        if (res.ok) return { suscriptor: suscriptor.nombre, estado: 'ENTREGADO', intentos: intento };
        ultimoError = `HTTP ${res.status}`;
      } catch (error) {
        ultimoError = (error as Error).message;
      }
      await new Promise((r) => setTimeout(r, this.backoffMs * 2 ** (intento - 1)));
    }
    console.warn(`[event-broker] entrega fallida de ${evento.type} a ${suscriptor.nombre}: ${ultimoError}`);
    return { suscriptor: suscriptor.nombre, estado: 'FALLIDO', intentos: this.maxIntentos, error: ultimoError };
  }
}
