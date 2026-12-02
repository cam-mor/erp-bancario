import { round2 } from '@erp/shared';

export interface Cuota {
  numero: number;
  fechaVencimiento: string;
  valorCuota: number;
  interes: number;
  abonoCapital: number;
  saldo: number;
  estado: 'PENDIENTE' | 'PAGADA';
  fechaPago?: string;
}

/** Convierte una tasa efectiva anual a tasa efectiva mensual. */
export function tasaMensual(tasaEA: number): number {
  return (1 + tasaEA) ** (1 / 12) - 1;
}

/** Cuota fija del sistema francés. */
export function cuotaFija(monto: number, tasaEA: number, plazoMeses: number): number {
  const i = tasaMensual(tasaEA);
  return round2((monto * i) / (1 - (1 + i) ** -plazoMeses));
}

/**
 * Servicio de dominio: genera la tabla de amortización (sistema francés,
 * cuota fija). La última cuota ajusta el redondeo para dejar saldo cero.
 */
export function generarPlanPagos(monto: number, tasaEA: number, plazoMeses: number, fechaInicio = new Date()): Cuota[] {
  const i = tasaMensual(tasaEA);
  const cuota = cuotaFija(monto, tasaEA, plazoMeses);
  const plan: Cuota[] = [];
  let saldo = monto;
  for (let n = 1; n <= plazoMeses; n++) {
    const interes = round2(saldo * i);
    let abono = round2(cuota - interes);
    if (n === plazoMeses) abono = round2(saldo);
    saldo = round2(saldo - abono);
    const vencimiento = new Date(fechaInicio);
    vencimiento.setMonth(vencimiento.getMonth() + n);
    plan.push({
      numero: n,
      fechaVencimiento: vencimiento.toISOString().slice(0, 10),
      valorCuota: round2(interes + abono),
      interes,
      abonoCapital: abono,
      saldo,
      estado: 'PENDIENTE',
    });
  }
  return plan;
}
