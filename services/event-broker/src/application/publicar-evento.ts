import { ValidationError, type DomainEvent } from '@erp/shared';
import type { Entregador, EventoRegistrado, Suscriptor } from '../domain/broker';

/**
 * Publica un evento: lo registra en el log (retención acotada) y lo
 * distribuye de forma asíncrona a todos los suscriptores (fan-out).
 */
export class PublicarEvento {
  private readonly log: EventoRegistrado[] = [];

  constructor(
    private readonly suscriptores: Suscriptor[],
    private readonly entregador: Entregador,
    private readonly retencion = 1000,
  ) {}

  execute(evento: DomainEvent): EventoRegistrado {
    if (!evento?.id || !evento?.type) throw new ValidationError('Evento inválido: id y type son obligatorios');
    const registro: EventoRegistrado = { evento, recibidoEn: new Date().toISOString(), entregas: [] };
    this.log.push(registro);
    if (this.log.length > this.retencion) this.log.shift();

    void Promise.all(this.suscriptores.map((s) => this.entregador.entregar(s, evento))).then((entregas) => {
      registro.entregas = entregas;
    });
    return registro;
  }

  listar(limite = 50, tipo?: string): EventoRegistrado[] {
    return this.log
      .filter((r) => !tipo || r.evento.type === tipo)
      .slice(-limite)
      .reverse();
  }

  estadisticas() {
    const porTipo: Record<string, number> = {};
    for (const r of this.log) porTipo[r.evento.type] = (porTipo[r.evento.type] ?? 0) + 1;
    return { total: this.log.length, porTipo, suscriptores: this.suscriptores };
  }
}
