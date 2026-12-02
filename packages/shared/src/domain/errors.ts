/**
 * Errores de dominio. No conocen HTTP: la capa de interfaces es la que
 * traduce cada código a un status de respuesta.
 */
export type DomainErrorCode =
  | 'VALIDATION_ERROR'
  | 'NOT_FOUND'
  | 'BUSINESS_RULE'
  | 'CONFLICT'
  | 'UPSTREAM_ERROR';

export class DomainError extends Error {
  constructor(
    message: string,
    public readonly code: DomainErrorCode = 'BUSINESS_RULE',
  ) {
    super(message);
    this.name = new.target.name;
  }
}

export class ValidationError extends DomainError {
  constructor(message: string) {
    super(message, 'VALIDATION_ERROR');
  }
}

export class NotFoundError extends DomainError {
  constructor(entidad: string, id: string) {
    super(`${entidad} '${id}' no encontrado`, 'NOT_FOUND');
  }
}

export class BusinessRuleError extends DomainError {
  constructor(message: string) {
    super(message, 'BUSINESS_RULE');
  }
}

export class ConflictError extends DomainError {
  constructor(message: string) {
    super(message, 'CONFLICT');
  }
}

export class UpstreamError extends DomainError {
  constructor(message: string) {
    super(message, 'UPSTREAM_ERROR');
  }
}

export interface Guard {
  required(value: unknown, field: string): void;
  positive(value: number, field: string): void;
  nonNegative(value: number, field: string): void;
  integerBetween(value: number, min: number, max: number, field: string): void;
  oneOf<T extends string>(value: unknown, options: readonly T[], field: string): asserts value is T;
}

/** Guardas de validación reutilizables por las entidades. */
export const guard: Guard = {
  required(value: unknown, field: string): void {
    if (value === undefined || value === null || value === '') {
      throw new ValidationError(`El campo '${field}' es obligatorio`);
    }
  },
  positive(value: number, field: string): void {
    if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
      throw new ValidationError(`El campo '${field}' debe ser un número mayor a cero`);
    }
  },
  nonNegative(value: number, field: string): void {
    if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
      throw new ValidationError(`El campo '${field}' debe ser un número mayor o igual a cero`);
    }
  },
  integerBetween(value: number, min: number, max: number, field: string): void {
    if (!Number.isInteger(value) || value < min || value > max) {
      throw new ValidationError(`El campo '${field}' debe ser un entero entre ${min} y ${max}`);
    }
  },
  oneOf<T extends string>(value: unknown, options: readonly T[], field: string): asserts value is T {
    if (!options.includes(value as T)) {
      throw new ValidationError(`El campo '${field}' debe ser uno de: ${options.join(', ')}`);
    }
  },
};
