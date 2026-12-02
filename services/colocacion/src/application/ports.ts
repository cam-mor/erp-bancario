export interface ClienteResumen {
  id: string;
  nombre: string;
  estadoKyc: 'PENDIENTE' | 'APROBADO' | 'RECHAZADO';
  ingresosMensuales: number;
}

export interface ClientesGateway {
  obtener(clienteId: string): Promise<ClienteResumen>;
}

export interface ResultadoScoring {
  score: number;
  nivelRiesgo: 'BAJO' | 'MEDIO' | 'ALTO';
  factores: string[];
}

/** Puerto hacia el motor de riesgo crediticio. */
export interface RiesgosGateway {
  scoring(input: {
    clienteId: string;
    tipoCredito: string;
    monto: number;
    plazoMeses: number;
    cuotaMensual: number;
    ingresosMensuales: number;
  }): Promise<ResultadoScoring>;
}

export interface CuentaResumen {
  id: string;
  clienteId: string;
  tipo: 'AHORRO' | 'CORRIENTE';
  numero: string;
}

/** Puerto hacia el Core de Captación para mover fondos. */
export interface CaptacionGateway {
  obtenerCuenta(cuentaId: string): Promise<CuentaResumen>;
  acreditarDesembolso(cuentaId: string, monto: number, referencia: string): Promise<void>;
  debitarPago(cuentaId: string, monto: number, referencia: string): Promise<void>;
}

export interface GeneradorId {
  nuevo(): string;
}
