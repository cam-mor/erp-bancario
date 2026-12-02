// Escenario de datos demo (mismo recorrido que scripts/seed.mjs).
type Call = (method: string, path: string, body: unknown, role: string, actor: string) => Promise<any>;

const CLIENTES = [
  { tipo: 'PERSONA', tipoDocumento: 'CC', numeroDocumento: '1020304050', nombre: 'Laura Martínez Rojas', email: 'laura.martinez@correo.co', telefono: '3104567890', ciudad: 'Bogotá', ingresosMensuales: 8_500_000 },
  { tipo: 'PERSONA', tipoDocumento: 'CC', numeroDocumento: '71234567', nombre: 'Andrés Felipe Gómez', email: 'andres.gomez@correo.co', telefono: '3157778899', ciudad: 'Medellín', ingresosMensuales: 3_200_000 },
  { tipo: 'EMPRESA', tipoDocumento: 'NIT', numeroDocumento: '900123456-7', nombre: 'Comercializadora del Caribe SAS', email: 'tesoreria@caribe.co', telefono: '6053456789', ciudad: 'Barranquilla', ingresosMensuales: 120_000_000 },
  { tipo: 'PERSONA', tipoDocumento: 'CC', numeroDocumento: '1098765432', nombre: 'Valentina Ospina', email: 'vospina@correo.co', telefono: '3001112233', ciudad: 'Bucaramanga', ingresosMensuales: 1_400_000 },
  { tipo: 'PERSONA', tipoDocumento: 'CC', numeroDocumento: '99999999', nombre: 'Persona Sancionada Demo', email: 'demo@correo.co', telefono: '3000000000', ciudad: 'Cali', ingresosMensuales: 5_000_000 },
];

export async function sembrarDatosDemo(call: Call): Promise<void> {
  const asesor = (m: string, p: string, b?: unknown) => call(m, p, b, 'ASESOR', 'asesor.bogota');
  const cajero = (m: string, p: string, b?: unknown) => call(m, p, b, 'CAJERO', 'cajero.medellin');
  const analista = (m: string, p: string) => call(m, p, {}, 'ANALISTA_CREDITO', 'analista.credito');
  const gerente = (m: string, p: string, b?: unknown) => call(m, p, b, 'GERENTE', 'gerente.oficina');

  const clientes = [];
  for (const c of CLIENTES) {
    const creado = await asesor('POST', '/clientes', c);
    clientes.push(await asesor('POST', `/clientes/${creado.id}/kyc`));
  }
  const [laura, andres, caribe, valentina] = clientes;

  const ahorroLaura = await asesor('POST', '/cuentas', { clienteId: laura.id, tipo: 'AHORRO', montoInicial: 2_500_000 });
  const corrienteLaura = await asesor('POST', '/cuentas', { clienteId: laura.id, tipo: 'CORRIENTE', montoInicial: 1_000_000 });
  const ahorroAndres = await asesor('POST', '/cuentas', { clienteId: andres.id, tipo: 'AHORRO', montoInicial: 400_000 });
  const corrienteCaribe = await asesor('POST', '/cuentas', { clienteId: caribe.id, tipo: 'CORRIENTE', montoInicial: 45_000_000 });
  await asesor('POST', '/cuentas', { clienteId: valentina.id, tipo: 'AHORRO', montoInicial: 150_000 });

  await cajero('POST', `/cuentas/${ahorroLaura.id}/depositos`, { monto: 1_200_000, canal: 'OFICINA' });
  await cajero('POST', `/cuentas/${corrienteLaura.id}/retiros`, { monto: 300_000, canal: 'OFICINA' });
  await cajero('POST', '/cuentas/transferencias', { cuentaOrigenId: ahorroLaura.id, cuentaDestinoId: ahorroAndres.id, monto: 250_000 });
  await cajero('POST', `/cuentas/${corrienteCaribe.id}/depositos`, { monto: 18_000_000, canal: 'OFICINA' });

  await asesor('POST', '/cdts', { cuentaOrigenId: ahorroLaura.id, monto: 2_000_000, plazoDias: 360 });

  const vehiculo = await asesor('POST', '/creditos', { clienteId: laura.id, tipo: 'VEHICULAR', monto: 60_000_000, plazoMeses: 60 });
  await analista('POST', `/creditos/${vehiculo.id}/evaluacion`);
  await gerente('POST', `/creditos/${vehiculo.id}/desembolso`, { cuentaId: ahorroLaura.id });
  await cajero('POST', `/creditos/${vehiculo.id}/pagos`, { cuentaId: ahorroLaura.id });
  await cajero('POST', `/creditos/${vehiculo.id}/pagos`, {});

  const educativo = await asesor('POST', '/creditos', { clienteId: andres.id, tipo: 'EDUCATIVO', monto: 12_000_000, plazoMeses: 36 });
  await analista('POST', `/creditos/${educativo.id}/evaluacion`);

  const libre = await asesor('POST', '/creditos', { clienteId: valentina.id, tipo: 'LIBRE_INVERSION', monto: 25_000_000, plazoMeses: 24 });
  await analista('POST', `/creditos/${libre.id}/evaluacion`);

  await gerente('POST', '/cuentas/procesos/liquidar-intereses', { dias: 30 });
}
