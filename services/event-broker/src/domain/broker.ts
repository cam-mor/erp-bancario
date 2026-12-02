import type { DomainEvent } from '@erp/shared';

export interface Suscriptor {
  nombre: string;
  url: string;
}

export interface Entrega {
  suscriptor: string;
  estado: 'ENTREGADO' | 'FALLIDO';
  intentos: number;
  error?: string;
}

export interface EventoRegistrado {
  evento: DomainEvent;
  recibidoEn: string;
  entregas: Entrega[];
}

/** Puerto de entrega de eventos a los suscriptores. */
export interface Entregador {
  entregar(suscriptor: Suscriptor, evento: DomainEvent): Promise<Entrega>;
}
