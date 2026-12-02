import { randomUUID } from 'node:crypto';

/**
 * Evento de dominio transaccional. Es el contrato de integración entre
 * microservicios (en la nube se transporta por Amazon MSK / EventBridge).
 */
export interface DomainEvent<T = Record<string, unknown>> {
  id: string;
  type: string;
  source: string;
  aggregateId: string;
  occurredAt: string;
  actor: string;
  payload: T;
}

export function createEvent<T extends object>(params: {
  source: string;
  type: string;
  aggregateId: string;
  payload: T;
  actor?: string;
}): DomainEvent<T> {
  return {
    id: randomUUID(),
    type: params.type,
    source: params.source,
    aggregateId: params.aggregateId,
    occurredAt: new Date().toISOString(),
    actor: params.actor ?? 'sistema',
    payload: params.payload,
  };
}
