export const TIPOS_CREDITO = ['HIPOTECARIO', 'VEHICULAR', 'EDUCATIVO', 'LIBRE_INVERSION'] as const;
export type TipoCredito = (typeof TIPOS_CREDITO)[number];

export interface ProductoCredito {
  nombre: string;
  tasaEA: number;
  plazoMinMeses: number;
  plazoMaxMeses: number;
  montoMin: number;
  montoMax: number;
}

/** Catálogo de productos de colocación con sus condiciones. */
export const PRODUCTOS_CREDITO: Record<TipoCredito, ProductoCredito> = {
  HIPOTECARIO: { nombre: 'Crédito hipotecario', tasaEA: 0.125, plazoMinMeses: 60, plazoMaxMeses: 360, montoMin: 30_000_000, montoMax: 1_500_000_000 },
  VEHICULAR: { nombre: 'Crédito vehicular', tasaEA: 0.165, plazoMinMeses: 12, plazoMaxMeses: 84, montoMin: 10_000_000, montoMax: 400_000_000 },
  EDUCATIVO: { nombre: 'Crédito educativo', tasaEA: 0.14, plazoMinMeses: 6, plazoMaxMeses: 60, montoMin: 1_000_000, montoMax: 150_000_000 },
  LIBRE_INVERSION: { nombre: 'Libre inversión', tasaEA: 0.22, plazoMinMeses: 6, plazoMaxMeses: 72, montoMin: 1_000_000, montoMax: 200_000_000 },
};

/** Política de crédito: capacidad de pago y score mínimo. */
export const POLITICA_CREDITO = {
  scoreMinimo: 600,
  maxRelacionCuotaIngreso: 0.4,
} as const;
