import { BusinessRuleError, ValidationError, guard, round2 } from '@erp/shared';

export type EstadoCdt = 'ACTIVO' | 'REDIMIDO';

export const MONTO_MINIMO_CDT = 500_000;
export const PLAZO_MINIMO_DIAS = 90;
export const PLAZO_MAXIMO_DIAS = 1800;
/** Retención en la fuente sobre rendimientos financieros. */
export const TARIFA_RETENCION = 0.04;

/** Tabla de tasas efectivas anuales según plazo. */
export const TABLA_TASAS_CDT = [
  { desde: 90, hasta: 179, tasaEA: 0.095 },
  { desde: 180, hasta: 359, tasaEA: 0.1 },
  { desde: 360, hasta: 539, tasaEA: 0.105 },
  { desde: 540, hasta: PLAZO_MAXIMO_DIAS, tasaEA: 0.11 },
] as const;

export function tasaParaPlazo(plazoDias: number): number {
  const rango = TABLA_TASAS_CDT.find((r) => plazoDias >= r.desde && plazoDias <= r.hasta);
  if (!rango) throw new ValidationError(`Plazo de CDT fuera de rango (${PLAZO_MINIMO_DIAS}-${PLAZO_MAXIMO_DIAS} días)`);
  return rango.tasaEA;
}

export interface LiquidacionCdt {
  capital: number;
  interesBruto: number;
  retencion: number;
  interesNeto: number;
  totalAPagar: number;
}

export interface CdtProps {
  id: string;
  numero: string;
  clienteId: string;
  cuentaOrigenId: string;
  monto: number;
  plazoDias: number;
  tasaEA: number;
  fechaApertura: string;
  fechaVencimiento: string;
  estado: EstadoCdt;
  liquidacion: LiquidacionCdt;
  fechaRedencion?: string;
}

/** Agregado CDT (Certificado de Depósito a Término). */
export class Cdt {
  private constructor(private props: CdtProps) {}

  static constituir(params: {
    id: string;
    numero: string;
    clienteId: string;
    cuentaOrigenId: string;
    monto: number;
    plazoDias: number;
    fecha?: Date;
  }): Cdt {
    guard.positive(params.monto, 'monto');
    guard.integerBetween(params.plazoDias, PLAZO_MINIMO_DIAS, PLAZO_MAXIMO_DIAS, 'plazoDias');
    if (params.monto < MONTO_MINIMO_CDT) throw new BusinessRuleError(`El monto mínimo de un CDT es ${MONTO_MINIMO_CDT}`);

    const tasaEA = tasaParaPlazo(params.plazoDias);
    const apertura = params.fecha ?? new Date();
    const vencimiento = new Date(apertura.getTime() + params.plazoDias * 86_400_000);
    return new Cdt({
      id: params.id,
      numero: params.numero,
      clienteId: params.clienteId,
      cuentaOrigenId: params.cuentaOrigenId,
      monto: params.monto,
      plazoDias: params.plazoDias,
      tasaEA,
      fechaApertura: apertura.toISOString(),
      fechaVencimiento: vencimiento.toISOString(),
      estado: 'ACTIVO',
      liquidacion: Cdt.liquidar(params.monto, tasaEA, params.plazoDias),
    });
  }

  static liquidar(capital: number, tasaEA: number, plazoDias: number): LiquidacionCdt {
    const interesBruto = round2(capital * ((1 + tasaEA) ** (plazoDias / 365) - 1));
    const retencion = round2(interesBruto * TARIFA_RETENCION);
    const interesNeto = round2(interesBruto - retencion);
    return { capital, interesBruto, retencion, interesNeto, totalAPagar: round2(capital + interesNeto) };
  }

  get id(): string {
    return this.props.id;
  }
  get clienteId(): string {
    return this.props.clienteId;
  }
  get liquidacion(): LiquidacionCdt {
    return this.props.liquidacion;
  }

  /** Un CDT solo se redime a su vencimiento (fecha simulable en el prototipo). */
  redimir(fecha: Date = new Date()): LiquidacionCdt {
    if (this.props.estado !== 'ACTIVO') throw new BusinessRuleError('El CDT ya fue redimido');
    if (fecha.getTime() < new Date(this.props.fechaVencimiento).getTime()) {
      throw new BusinessRuleError(`El CDT no puede redimirse antes de su vencimiento (${this.props.fechaVencimiento.slice(0, 10)})`);
    }
    this.props.estado = 'REDIMIDO';
    this.props.fechaRedencion = fecha.toISOString();
    return this.props.liquidacion;
  }

  toJSON(): CdtProps {
    return { ...this.props };
  }
}
