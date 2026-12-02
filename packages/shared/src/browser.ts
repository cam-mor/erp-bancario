// Entrada del shared kernel para el navegador (modo demo del portal web).
// Excluye el servidor HTTP (Express) y el cliente HTTP entre servicios.
export * from './domain/errors';
export * from './domain/events';
export * from './domain/money';
export * from './application/ports';
export { InMemoryEventPublisher } from './infrastructure/http-event-publisher';
export * from './infrastructure/in-memory-repository';

export function env(_key: string, fallback: string): string {
  return fallback;
}

export function envInt(_key: string, fallback: number): number {
  return fallback;
}

/** En modo demo no hay llamadas HTTP entre servicios: los gateways son en proceso. */
export async function httpJson<T>(url: string): Promise<T> {
  throw new Error(`httpJson no disponible en el navegador (${url})`);
}
