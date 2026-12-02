import { BusinessRuleError, type DomainEvent } from '@erp/shared';
import type { NivelRiesgo } from './scoring';

export type TipoAlerta = 'AML' | 'FRAUDE' | 'OPERACIONAL';

export interface AlertaProps {
  id: string;
  tipo: TipoAlerta;
  nivel: NivelRiesgo;
  regla: string;
  descripcion: string;
  clienteId?: string;
  eventoOrigenId: string;
  aggregateId: string;
  estado: 'ABIERTA' | 'CERRADA';
  fecha: string;
  cierre?: { por: string; observacion: string; fecha: string };
}

export class Alerta {
  constructor(private props: AlertaProps) {}

  get id(): string {
    return this.props.id;
  }
  get clienteId(): string | undefined {
    return this.props.clienteId;
  }
  get estado(): AlertaProps['estado'] {
    return this.props.estado;
  }
  get nivel(): NivelRiesgo {
    return this.props.nivel;
  }

  cerrar(por: string, observacion: string): void {
    if (this.props.estado === 'CERRADA') throw new BusinessRuleError('La alerta ya está cerrada');
    this.props.estado = 'CERRADA';
    this.props.cierre = { por, observacion, fecha: new Date().toISOString() };
  }

  toJSON(): AlertaProps {
    return { ...this.props };
  }
}

export const UMBRAL_REPORTE_EFECTIVO = 10_000_000; // Reporte de transacciones en efectivo (UIAF)
export const UMBRAL_ALTO = 50_000_000;
export const UMBRAL_TRANSFERENCIA = 20_000_000;

export type AlertaDraft = Omit<AlertaProps, 'id' | 'estado' | 'fecha' | 'eventoOrigenId' | 'aggregateId'>;

/**
 * Reglas de monitoreo transaccional (SARLAFT / prevención de fraude)
 * aplicadas sobre los eventos de dominio publicados por el Core Banking.
 */
export function evaluarEvento(evento: DomainEvent): AlertaDraft[] {
  const p = evento.payload as Record<string, unknown>;
  const monto = Number(p.monto ?? 0);
  const clienteId = p.clienteId as string | undefined;
  const alertas: AlertaDraft[] = [];

  const efectivo =
    (evento.type === 'DepositoRealizado' && p.tipoMovimiento === 'DEPOSITO') ||
    (evento.type === 'RetiroRealizado' && p.tipoMovimiento === 'RETIRO');

  if (efectivo && monto >= UMBRAL_ALTO) {
    alertas.push({
      tipo: 'AML',
      nivel: 'ALTO',
      regla: 'AML-002',
      descripcion: `Operación en efectivo atípica por ${monto.toLocaleString('es-CO')} COP: posible lavado de activos`,
      clienteId,
    });
  } else if (efectivo && monto >= UMBRAL_REPORTE_EFECTIVO) {
    alertas.push({
      tipo: 'AML',
      nivel: 'MEDIO',
      regla: 'AML-001',
      descripcion: `Transacción en efectivo ≥ 10M COP (${monto.toLocaleString('es-CO')}): requiere reporte UIAF`,
      clienteId,
    });
  }

  if (evento.type === 'TransferenciaRealizada' && monto >= UMBRAL_TRANSFERENCIA) {
    alertas.push({
      tipo: 'FRAUDE',
      nivel: 'MEDIO',
      regla: 'FRD-001',
      descripcion: `Transferencia de alto valor (${monto.toLocaleString('es-CO')} COP): validar con el cliente`,
      clienteId,
    });
  }

  if (evento.type === 'CreditoRechazado') {
    alertas.push({
      tipo: 'OPERACIONAL',
      nivel: 'BAJO',
      regla: 'CRD-001',
      descripcion: `Crédito rechazado: ${((p.motivos as string[]) ?? []).join('; ')}`,
      clienteId,
    });
  }
  return alertas;
}
