import { round2, type DomainEvent } from '@erp/shared';
import type { Partida } from './asiento';
import { cuentaCartera, cuentaPasivoDeposito } from './plan-cuentas';

export interface AsientoDraft {
  descripcion: string;
  partidas: Omit<Partida, 'nombreCuenta'>[];
}

type Regla = (p: Record<string, any>) => AsientoDraft | null;

const D = (cuenta: string, valor: number) => ({ cuenta, debito: round2(valor), credito: 0 });
const C = (cuenta: string, valor: number) => ({ cuenta, debito: 0, credito: round2(valor) });

/**
 * Política contable: traduce cada evento de negocio en su asiento de
 * partida doble. Es la integración "por eventos" entre el Core Banking y
 * la Gestión Financiera, sin acoplamiento directo entre servicios.
 */
const REGLAS: Record<string, Regla> = {
  CuentaAbierta: (p) =>
    p.montoInicial > 0
      ? { descripcion: `Apertura cuenta ${p.numero}`, partidas: [D('1105', p.montoInicial), C(cuentaPasivoDeposito(p.tipoCuenta), p.montoInicial)] }
      : null,

  DepositoRealizado: (p) =>
    p.tipoMovimiento === 'DEPOSITO'
      ? { descripcion: `Depósito en efectivo (${p.canal})`, partidas: [D('1105', p.monto), C(cuentaPasivoDeposito(p.tipoCuenta), p.monto)] }
      : null,

  RetiroRealizado: (p) =>
    p.tipoMovimiento === 'RETIRO'
      ? {
          descripcion: `Retiro de efectivo (${p.canal})`,
          partidas: [
            D(cuentaPasivoDeposito(p.tipoCuenta), p.monto + (p.gmf ?? 0)),
            C('1105', p.monto),
            C('2445', p.gmf ?? 0),
          ],
        }
      : null,

  TransferenciaRealizada: (p) => ({
    descripcion: 'Transferencia entre cuentas',
    partidas: [
      D(cuentaPasivoDeposito(p.tipoCuentaOrigen), p.monto + (p.gmf ?? 0)),
      C(cuentaPasivoDeposito(p.tipoCuentaDestino), p.monto),
      C('2445', p.gmf ?? 0),
    ],
  }),

  InteresesLiquidados: (p) => ({
    descripcion: `Causación intereses de ahorro (${p.dias} días)`,
    partidas: [D('5102', p.monto), C(cuentaPasivoDeposito(p.tipoCuenta), p.monto)],
  }),

  CdtConstituido: (p) => ({
    descripcion: `Constitución CDT a ${p.plazoDias} días`,
    partidas: [D(cuentaPasivoDeposito(p.tipoCuentaOrigen), p.monto), C('2107', p.monto)],
  }),

  CdtRedimido: (p) => ({
    descripcion: 'Redención de CDT',
    partidas: [
      D('2107', p.capital),
      D('5102', p.interesBruto),
      C(cuentaPasivoDeposito(p.tipoCuentaDestino), p.totalAPagar),
      C('2436', p.retencion),
    ],
  }),

  CreditoDesembolsado: (p) => ({
    descripcion: `Desembolso crédito ${p.tipo}`,
    partidas: [D(cuentaCartera(p.tipo), p.monto), C(cuentaPasivoDeposito(p.tipoCuenta), p.monto)],
  }),

  CuotaPagada: (p) => ({
    descripcion: `Pago cuota ${p.numeroCuota} crédito ${p.tipo} (${p.canal})`,
    partidas: [
      D(p.canal === 'CAJA' ? '1105' : cuentaPasivoDeposito(p.tipoCuenta), p.valorCuota),
      C(cuentaCartera(p.tipo), p.abonoCapital),
      C('4102', p.interes),
    ],
  }),
};

export function asientoParaEvento(evento: DomainEvent): AsientoDraft | null {
  const regla = REGLAS[evento.type];
  return regla ? regla(evento.payload as Record<string, any>) : null;
}

export const EVENTOS_CONTABLES = Object.keys(REGLAS);
