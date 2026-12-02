export interface ResultadoScreening {
  coincidencia: boolean;
  nivel: 'BAJO' | 'MEDIO' | 'ALTO';
  motivo?: string;
}

/** Puerto hacia el dominio de Riesgos para el screening AML / listas restrictivas. */
export interface RiesgosGateway {
  screeningAml(input: { tipoDocumento: string; numeroDocumento: string; nombre: string }): Promise<ResultadoScreening>;
}

export interface GeneradorId {
  nuevo(): string;
}
