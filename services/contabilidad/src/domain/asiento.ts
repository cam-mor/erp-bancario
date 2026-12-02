import { BusinessRuleError, ValidationError, round2 } from '@erp/shared';
import { PLAN_CUENTAS } from './plan-cuentas';

export interface Partida {
  cuenta: string;
  nombreCuenta: string;
  debito: number;
  credito: number;
}

export interface AsientoProps {
  id: string;
  numero: number;
  fecha: string;
  descripcion: string;
  eventoOrigen: { id: string; tipo: string; servicio: string; aggregateId: string };
  partidas: Partida[];
  totalDebito: number;
  totalCredito: number;
}

/**
 * Asiento contable de partida doble. Invariante: la suma de débitos es
 * igual a la suma de créditos y todas las cuentas existen en el PUC.
 */
export class Asiento {
  private constructor(private readonly props: AsientoProps) {}

  static crear(params: Omit<AsientoProps, 'partidas' | 'totalDebito' | 'totalCredito'> & { partidas: Omit<Partida, 'nombreCuenta'>[] }): Asiento {
    const partidas = params.partidas
      .filter((p) => p.debito > 0 || p.credito > 0)
      .map((p) => {
        const cuenta = PLAN_CUENTAS[p.cuenta];
        if (!cuenta) throw new ValidationError(`La cuenta ${p.cuenta} no existe en el plan de cuentas`);
        if (p.debito < 0 || p.credito < 0) throw new ValidationError('Los valores de una partida no pueden ser negativos');
        return { cuenta: p.cuenta, nombreCuenta: cuenta.nombre, debito: round2(p.debito), credito: round2(p.credito) };
      });
    if (partidas.length < 2) throw new BusinessRuleError('Un asiento requiere al menos dos partidas');
    const totalDebito = round2(partidas.reduce((s, p) => s + p.debito, 0));
    const totalCredito = round2(partidas.reduce((s, p) => s + p.credito, 0));
    if (totalDebito !== totalCredito) {
      throw new BusinessRuleError(`Asiento descuadrado: débitos ${totalDebito} ≠ créditos ${totalCredito}`);
    }
    return new Asiento({ ...params, partidas, totalDebito, totalCredito });
  }

  get id(): string {
    return this.props.id;
  }
  get partidas(): Partida[] {
    return this.props.partidas;
  }

  toJSON(): AsientoProps {
    return { ...this.props, partidas: this.props.partidas.map((p) => ({ ...p })) };
  }
}
