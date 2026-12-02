import { randomUUID } from 'node:crypto';
import { BusinessRuleError, guard, round2 } from '@erp/shared';

export const TIPOS_CUENTA = ['AHORRO', 'CORRIENTE'] as const;
export type TipoCuenta = (typeof TIPOS_CUENTA)[number];
export type EstadoCuenta = 'ACTIVA' | 'BLOQUEADA' | 'CANCELADA';

export type TipoMovimiento =
  | 'APERTURA'
  | 'DEPOSITO'
  | 'RETIRO'
  | 'TRANSFERENCIA_ENVIADA'
  | 'TRANSFERENCIA_RECIBIDA'
  | 'DESEMBOLSO_CREDITO'
  | 'PAGO_CREDITO'
  | 'CONSTITUCION_CDT'
  | 'REDENCION_CDT'
  | 'INTERESES'
  | 'GMF';

export interface Movimiento {
  id: string;
  tipo: TipoMovimiento;
  naturaleza: 'CREDITO' | 'DEBITO';
  monto: number;
  saldoResultante: number;
  descripcion: string;
  fecha: string;
}

export interface CuentaProps {
  id: string;
  numero: string;
  clienteId: string;
  tipo: TipoCuenta;
  saldo: number;
  estado: EstadoCuenta;
  tasaInteresEA: number;
  cupoSobregiro: number;
  fechaApertura: string;
  movimientos: Movimiento[];
}

/** Parámetros de producto (en producción vendrían del catálogo de productos). */
export const PARAMETROS_CUENTA: Record<TipoCuenta, { tasaInteresEA: number; cupoSobregiro: number; montoMinimoApertura: number }> = {
  AHORRO: { tasaInteresEA: 0.045, cupoSobregiro: 0, montoMinimoApertura: 0 },
  CORRIENTE: { tasaInteresEA: 0, cupoSobregiro: 2_000_000, montoMinimoApertura: 100_000 },
};

/** Gravamen a los Movimientos Financieros (4 x 1000). */
export const TARIFA_GMF = 0.004;

/**
 * Agregado Cuenta (ahorro o corriente). Garantiza las invariantes del
 * Core Banking: no hay retiros sin fondos (salvo cupo de sobregiro en
 * cuentas corrientes), no se operan cuentas bloqueadas y cada cambio de
 * saldo queda registrado como movimiento.
 */
export class Cuenta {
  private constructor(private props: CuentaProps) {}

  static abrir(params: { id: string; numero: string; clienteId: string; tipo: TipoCuenta; montoInicial: number }): Cuenta {
    guard.oneOf(params.tipo, TIPOS_CUENTA, 'tipo');
    guard.nonNegative(params.montoInicial, 'montoInicial');
    const p = PARAMETROS_CUENTA[params.tipo];
    if (params.montoInicial < p.montoMinimoApertura) {
      throw new BusinessRuleError(`La cuenta ${params.tipo} requiere un depósito inicial mínimo de ${p.montoMinimoApertura}`);
    }
    const cuenta = new Cuenta({
      id: params.id,
      numero: params.numero,
      clienteId: params.clienteId,
      tipo: params.tipo,
      saldo: 0,
      estado: 'ACTIVA',
      tasaInteresEA: p.tasaInteresEA,
      cupoSobregiro: p.cupoSobregiro,
      fechaApertura: new Date().toISOString(),
      movimientos: [],
    });
    if (params.montoInicial > 0) cuenta.acreditar(params.montoInicial, 'APERTURA', 'Depósito de apertura');
    return cuenta;
  }

  get id(): string {
    return this.props.id;
  }
  get numero(): string {
    return this.props.numero;
  }
  get clienteId(): string {
    return this.props.clienteId;
  }
  get tipo(): TipoCuenta {
    return this.props.tipo;
  }
  get saldo(): number {
    return this.props.saldo;
  }
  get estado(): EstadoCuenta {
    return this.props.estado;
  }
  get saldoDisponible(): number {
    return round2(this.props.saldo + this.props.cupoSobregiro);
  }

  /** Abona dinero a la cuenta. */
  acreditar(monto: number, tipo: TipoMovimiento, descripcion: string): Movimiento {
    guard.positive(monto, 'monto');
    this.asegurarActiva();
    this.props.saldo = round2(this.props.saldo + monto);
    return this.registrar(tipo, 'CREDITO', monto, descripcion);
  }

  /**
   * Debita dinero de la cuenta. Aplica GMF (4x1000) a retiros y
   * transferencias desde cuentas corrientes. Devuelve el valor del GMF cobrado.
   */
  debitar(monto: number, tipo: TipoMovimiento, descripcion: string): { movimiento: Movimiento; gmf: number } {
    guard.positive(monto, 'monto');
    this.asegurarActiva();
    const aplicaGmf = this.props.tipo === 'CORRIENTE' && (tipo === 'RETIRO' || tipo === 'TRANSFERENCIA_ENVIADA');
    const gmf = aplicaGmf ? round2(monto * TARIFA_GMF) : 0;
    if (monto + gmf > this.saldoDisponible) {
      throw new BusinessRuleError(
        `Fondos insuficientes: disponible ${this.saldoDisponible}, requerido ${round2(monto + gmf)}`,
      );
    }
    this.props.saldo = round2(this.props.saldo - monto);
    const movimiento = this.registrar(tipo, 'DEBITO', monto, descripcion);
    if (gmf > 0) {
      this.props.saldo = round2(this.props.saldo - gmf);
      this.registrar('GMF', 'DEBITO', gmf, 'Gravamen movimientos financieros 4x1000');
    }
    return { movimiento, gmf };
  }

  /** Liquida intereses de ahorro por un número de días (capitalización diaria efectiva). */
  liquidarIntereses(dias: number): number {
    guard.integerBetween(dias, 1, 366, 'dias');
    if (this.props.tasaInteresEA <= 0 || this.props.saldo <= 0 || this.props.estado !== 'ACTIVA') return 0;
    const interes = round2(this.props.saldo * ((1 + this.props.tasaInteresEA) ** (dias / 365) - 1));
    if (interes <= 0) return 0;
    this.acreditar(interes, 'INTERESES', `Liquidación de intereses (${dias} días)`);
    return interes;
  }

  bloquear(): void {
    if (this.props.estado === 'CANCELADA') throw new BusinessRuleError('La cuenta está cancelada');
    this.props.estado = 'BLOQUEADA';
  }

  desbloquear(): void {
    if (this.props.estado !== 'BLOQUEADA') throw new BusinessRuleError('La cuenta no está bloqueada');
    this.props.estado = 'ACTIVA';
  }

  toJSON(): CuentaProps {
    return { ...this.props, movimientos: [...this.props.movimientos] };
  }

  resumen(): Omit<CuentaProps, 'movimientos'> & { saldoDisponible: number } {
    const { movimientos: _m, ...rest } = this.props;
    return { ...rest, saldoDisponible: this.saldoDisponible };
  }

  private asegurarActiva(): void {
    if (this.props.estado !== 'ACTIVA') throw new BusinessRuleError(`La cuenta ${this.props.numero} está ${this.props.estado}`);
  }

  private registrar(tipo: TipoMovimiento, naturaleza: Movimiento['naturaleza'], monto: number, descripcion: string): Movimiento {
    const mov: Movimiento = {
      id: randomUUID(),
      tipo,
      naturaleza,
      monto: round2(monto),
      saldoResultante: this.props.saldo,
      descripcion,
      fecha: new Date().toISOString(),
    };
    this.props.movimientos.push(mov);
    return mov;
  }
}
