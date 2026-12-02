import { BusinessRuleError, ValidationError, guard, round2 } from '@erp/shared';
import { cuotaFija, generarPlanPagos, type Cuota } from './amortizacion';
import { POLITICA_CREDITO, PRODUCTOS_CREDITO, TIPOS_CREDITO, type TipoCredito } from './productos';

export type EstadoCredito = 'SOLICITADO' | 'APROBADO' | 'RECHAZADO' | 'DESEMBOLSADO' | 'PAGADO';

export interface EvaluacionCredito {
  score: number;
  nivelRiesgo: 'BAJO' | 'MEDIO' | 'ALTO';
  relacionCuotaIngreso: number;
  decision: 'APROBADO' | 'RECHAZADO';
  motivos: string[];
  analista: string;
  fecha: string;
}

export interface CreditoProps {
  id: string;
  numero: string;
  clienteId: string;
  tipo: TipoCredito;
  monto: number;
  plazoMeses: number;
  tasaEA: number;
  cuotaMensual: number;
  ingresosMensuales: number;
  estado: EstadoCredito;
  saldoCapital: number;
  fechaSolicitud: string;
  evaluacion?: EvaluacionCredito;
  cuentaDesembolsoId?: string;
  fechaDesembolso?: string;
  planPagos: Cuota[];
}

/**
 * Agregado Crédito. Modela el ciclo de vida completo de una operación de
 * colocación: solicitud → evaluación → desembolso → pago de cuotas.
 */
export class Credito {
  private constructor(private props: CreditoProps) {}

  static validarCondiciones(tipo: TipoCredito, monto: number, plazoMeses: number): void {
    guard.oneOf(tipo, TIPOS_CREDITO, 'tipo');
    guard.positive(monto, 'monto');
    const p = PRODUCTOS_CREDITO[tipo];
    if (monto < p.montoMin || monto > p.montoMax) {
      throw new ValidationError(`${p.nombre}: el monto debe estar entre ${p.montoMin} y ${p.montoMax}`);
    }
    if (!Number.isInteger(plazoMeses) || plazoMeses < p.plazoMinMeses || plazoMeses > p.plazoMaxMeses) {
      throw new ValidationError(`${p.nombre}: el plazo debe estar entre ${p.plazoMinMeses} y ${p.plazoMaxMeses} meses`);
    }
  }

  static solicitar(params: {
    id: string;
    numero: string;
    clienteId: string;
    tipo: TipoCredito;
    monto: number;
    plazoMeses: number;
    ingresosMensuales: number;
  }): Credito {
    Credito.validarCondiciones(params.tipo, params.monto, params.plazoMeses);
    guard.nonNegative(params.ingresosMensuales, 'ingresosMensuales');
    const tasaEA = PRODUCTOS_CREDITO[params.tipo].tasaEA;
    return new Credito({
      ...params,
      tasaEA,
      cuotaMensual: cuotaFija(params.monto, tasaEA, params.plazoMeses),
      estado: 'SOLICITADO',
      saldoCapital: 0,
      fechaSolicitud: new Date().toISOString(),
      planPagos: [],
    });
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
  get tipo(): TipoCredito {
    return this.props.tipo;
  }
  get monto(): number {
    return this.props.monto;
  }
  get estado(): EstadoCredito {
    return this.props.estado;
  }
  get cuotaMensual(): number {
    return this.props.cuotaMensual;
  }
  get ingresosMensuales(): number {
    return this.props.ingresosMensuales;
  }
  get plazoMeses(): number {
    return this.props.plazoMeses;
  }

  /** UC-007 Aplica la política de crédito al resultado del scoring. */
  evaluar(resultado: { score: number; nivelRiesgo: EvaluacionCredito['nivelRiesgo'] }, analista: string): EvaluacionCredito {
    if (this.props.estado !== 'SOLICITADO') throw new BusinessRuleError(`El crédito ya fue evaluado (estado ${this.props.estado})`);
    const relacion = this.props.ingresosMensuales > 0 ? round2(this.props.cuotaMensual / this.props.ingresosMensuales) : Infinity;
    const motivos: string[] = [];
    if (resultado.score < POLITICA_CREDITO.scoreMinimo) {
      motivos.push(`Score ${resultado.score} inferior al mínimo (${POLITICA_CREDITO.scoreMinimo})`);
    }
    if (relacion > POLITICA_CREDITO.maxRelacionCuotaIngreso) {
      motivos.push(`La cuota compromete el ${Math.round(relacion * 100)}% de los ingresos (máx. ${POLITICA_CREDITO.maxRelacionCuotaIngreso * 100}%)`);
    }
    const decision = motivos.length === 0 ? 'APROBADO' : 'RECHAZADO';
    if (decision === 'APROBADO') motivos.push('Cumple política de crédito');
    const evaluacion: EvaluacionCredito = {
      score: resultado.score,
      nivelRiesgo: resultado.nivelRiesgo,
      relacionCuotaIngreso: Number.isFinite(relacion) ? relacion : 999,
      decision,
      motivos,
      analista,
      fecha: new Date().toISOString(),
    };
    this.props.evaluacion = evaluacion;
    this.props.estado = decision;
    return evaluacion;
  }

  /** UC-008 Desembolsa el crédito aprobado y genera el plan de pagos. */
  desembolsar(cuentaId: string, fecha = new Date()): void {
    if (this.props.estado !== 'APROBADO') throw new BusinessRuleError(`Solo se desembolsan créditos aprobados (estado ${this.props.estado})`);
    guard.required(cuentaId, 'cuentaId');
    this.props.estado = 'DESEMBOLSADO';
    this.props.cuentaDesembolsoId = cuentaId;
    this.props.fechaDesembolso = fecha.toISOString();
    this.props.saldoCapital = this.props.monto;
    this.props.planPagos = generarPlanPagos(this.props.monto, this.props.tasaEA, this.props.plazoMeses, fecha);
  }

  /** UC-009 Aplica el pago de la siguiente cuota pendiente. */
  siguienteCuota(): Cuota {
    if (this.props.estado !== 'DESEMBOLSADO') throw new BusinessRuleError(`El crédito no tiene cuotas por pagar (estado ${this.props.estado})`);
    const cuota = this.props.planPagos.find((c) => c.estado === 'PENDIENTE');
    if (!cuota) throw new BusinessRuleError('El crédito no tiene cuotas pendientes');
    return cuota;
  }

  pagarCuota(fecha = new Date()): Cuota {
    const cuota = this.siguienteCuota();
    cuota.estado = 'PAGADA';
    cuota.fechaPago = fecha.toISOString();
    this.props.saldoCapital = cuota.saldo;
    if (this.props.planPagos.every((c) => c.estado === 'PAGADA')) this.props.estado = 'PAGADO';
    return { ...cuota };
  }

  toJSON(): CreditoProps {
    return { ...this.props, planPagos: this.props.planPagos.map((c) => ({ ...c })) };
  }

  resumen() {
    const { planPagos, ...rest } = this.props;
    const pagadas = planPagos.filter((c) => c.estado === 'PAGADA').length;
    return { ...rest, cuotasPagadas: pagadas, cuotasPendientes: planPagos.length - pagadas };
  }
}
