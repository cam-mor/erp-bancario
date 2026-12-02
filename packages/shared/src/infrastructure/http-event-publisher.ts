import type { EventPublisher } from '../application/ports';
import type { DomainEvent } from '../domain/events';

/**
 * Adaptador que publica eventos en el broker HTTP del prototipo.
 * En producción se reemplaza por un adaptador de Amazon MSK (Kafka) sin
 * tocar los casos de uso, gracias al puerto EventPublisher.
 */
export class HttpEventPublisher implements EventPublisher {
  constructor(private readonly brokerUrl: string) {}

  async publish(event: DomainEvent): Promise<void> {
    try {
      const res = await fetch(`${this.brokerUrl}/publish`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(event),
      });
      if (!res.ok) {
        console.warn(`[event-publisher] broker respondió ${res.status} para ${event.type}`);
      }
    } catch (error) {
      // Fail-soft: la transacción de negocio no se revierte si el broker no está disponible.
      console.warn(`[event-publisher] no se pudo publicar ${event.type}: ${(error as Error).message}`);
    }
  }
}

/** Publicador en memoria, útil para pruebas unitarias. */
export class InMemoryEventPublisher implements EventPublisher {
  readonly events: DomainEvent[] = [];

  async publish(event: DomainEvent): Promise<void> {
    this.events.push(event);
  }
}
