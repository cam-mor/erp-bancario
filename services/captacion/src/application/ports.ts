export interface ClienteResumen {
  id: string;
  nombre: string;
  estadoKyc: 'PENDIENTE' | 'APROBADO' | 'RECHAZADO';
}

/** Puerto hacia el dominio de Clientes (CRM). */
export interface ClientesGateway {
  obtener(clienteId: string): Promise<ClienteResumen>;
}

export interface GeneradorId {
  nuevo(): string;
}
