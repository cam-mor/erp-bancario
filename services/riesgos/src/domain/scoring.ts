export type NivelRiesgo = 'BAJO' | 'MEDIO' | 'ALTO';

export interface DatosScoring {
  tipoCredito: string;
  monto: number;
  plazoMeses: number;
  cuotaMensual: number;
  ingresosMensuales: number;
  alertasAbiertas: number;
}

export interface ResultadoScoring {
  score: number;
  nivelRiesgo: NivelRiesgo;
  factores: string[];
}

const AJUSTE_GARANTIA: Record<string, [number, string]> = {
  HIPOTECARIO: [30, 'Garantía hipotecaria'],
  VEHICULAR: [20, 'Garantía prendaria'],
  EDUCATIVO: [10, 'Destino educativo'],
  LIBRE_INVERSION: [-20, 'Crédito sin garantía'],
};

/**
 * Modelo de scoring crediticio (simplificado, explicable). Rango 300-900.
 * En producción se reemplaza por un modelo predictivo servido desde la
 * plataforma de BI/ML, manteniendo este mismo contrato.
 */
export function calcularScore(d: DatosScoring): ResultadoScoring {
  let score = 650;
  const factores: string[] = ['Puntaje base 650'];
  const sumar = (puntos: number, motivo: string) => {
    score += puntos;
    factores.push(`${puntos >= 0 ? '+' : ''}${puntos} ${motivo}`);
  };

  const relacion = d.ingresosMensuales > 0 ? d.cuotaMensual / d.ingresosMensuales : Infinity;
  const pct = Number.isFinite(relacion) ? `${Math.round(relacion * 100)}%` : 'sin ingresos';
  if (relacion <= 0.2) sumar(120, `Cuota/ingreso holgada (${pct})`);
  else if (relacion <= 0.3) sumar(60, `Cuota/ingreso adecuada (${pct})`);
  else if (relacion <= 0.4) sumar(0, `Cuota/ingreso en el límite (${pct})`);
  else if (relacion <= 0.5) sumar(-120, `Cuota/ingreso alta (${pct})`);
  else sumar(-250, `Cuota/ingreso excesiva (${pct})`);

  if (d.ingresosMensuales >= 10_000_000) sumar(40, 'Ingresos altos');
  else if (d.ingresosMensuales >= 4_000_000) sumar(20, 'Ingresos medios');
  else if (d.ingresosMensuales < 1_500_000) sumar(-40, 'Ingresos bajos');

  const garantia = AJUSTE_GARANTIA[d.tipoCredito];
  if (garantia) sumar(garantia[0], garantia[1]);

  if (d.plazoMeses > 120) sumar(-10, 'Plazo largo');
  if (d.alertasAbiertas > 0) sumar(-100 * d.alertasAbiertas, `${d.alertasAbiertas} alerta(s) AML/fraude abiertas`);

  score = Math.max(300, Math.min(900, Math.round(score)));
  const nivelRiesgo: NivelRiesgo = score >= 750 ? 'BAJO' : score >= 600 ? 'MEDIO' : 'ALTO';
  return { score, nivelRiesgo, factores };
}
