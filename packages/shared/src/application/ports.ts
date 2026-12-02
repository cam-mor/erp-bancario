import type { DomainEvent } from '../domain/events';

/** Puerto de salida para publicar eventos de dominio en el bus de integración. */
export interface EventPublisher {
  publish(event: DomainEvent): Promise<void>;
}

/** Puerto de entrada genérico para casos de uso. */
export interface UseCase<Input, Output> {
  execute(input: Input): Promise<Output>;
}
