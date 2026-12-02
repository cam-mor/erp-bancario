// Dominio (sin dependencias externas)
export * from './domain/errors';
export * from './domain/events';
export * from './domain/money';

// Aplicación (puertos)
export * from './application/ports';

// Infraestructura (adaptadores reutilizables)
export * from './infrastructure/http-event-publisher';
export * from './infrastructure/in-memory-repository';
export * from './infrastructure/http-client';
export * from './infrastructure/env';

// Interfaces (servidor HTTP base)
export * from './interfaces/http/server';
