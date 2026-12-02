export type NaturalezaCuenta = 'DEBITO' | 'CREDITO';
export type ClaseCuenta = 'ACTIVO' | 'PASIVO' | 'INGRESO' | 'GASTO';

export interface CuentaContable {
  codigo: string;
  nombre: string;
  clase: ClaseCuenta;
  naturaleza: NaturalezaCuenta;
}

/** Plan Único de Cuentas simplificado para el sector financiero (prototipo). */
export const PLAN_CUENTAS: Record<string, CuentaContable> = {
  '1105': { codigo: '1105', nombre: 'Caja', clase: 'ACTIVO', naturaleza: 'DEBITO' },
  '1405': { codigo: '1405', nombre: 'Cartera de vivienda (hipotecario)', clase: 'ACTIVO', naturaleza: 'DEBITO' },
  '1410': { codigo: '1410', nombre: 'Cartera de consumo – vehicular', clase: 'ACTIVO', naturaleza: 'DEBITO' },
  '1415': { codigo: '1415', nombre: 'Cartera de consumo – educativo', clase: 'ACTIVO', naturaleza: 'DEBITO' },
  '1420': { codigo: '1420', nombre: 'Cartera de consumo – libre inversión', clase: 'ACTIVO', naturaleza: 'DEBITO' },
  '2105': { codigo: '2105', nombre: 'Depósitos en cuenta corriente', clase: 'PASIVO', naturaleza: 'CREDITO' },
  '2107': { codigo: '2107', nombre: 'Certificados de depósito a término (CDT)', clase: 'PASIVO', naturaleza: 'CREDITO' },
  '2120': { codigo: '2120', nombre: 'Depósitos de ahorro', clase: 'PASIVO', naturaleza: 'CREDITO' },
  '2436': { codigo: '2436', nombre: 'Retención en la fuente por pagar', clase: 'PASIVO', naturaleza: 'CREDITO' },
  '2445': { codigo: '2445', nombre: 'GMF por pagar (4x1000)', clase: 'PASIVO', naturaleza: 'CREDITO' },
  '4102': { codigo: '4102', nombre: 'Ingresos por intereses de cartera', clase: 'INGRESO', naturaleza: 'CREDITO' },
  '5102': { codigo: '5102', nombre: 'Gastos por intereses de depósitos', clase: 'GASTO', naturaleza: 'DEBITO' },
};

export function cuentaPasivoDeposito(tipoCuenta: unknown): string {
  return tipoCuenta === 'CORRIENTE' ? '2105' : '2120';
}

export function cuentaCartera(tipoCredito: unknown): string {
  switch (tipoCredito) {
    case 'HIPOTECARIO':
      return '1405';
    case 'VEHICULAR':
      return '1410';
    case 'EDUCATIVO':
      return '1415';
    default:
      return '1420';
  }
}
