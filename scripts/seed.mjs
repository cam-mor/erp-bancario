// Carga datos de demostración a través del API Gateway, recorriendo los
// principales casos de uso de extremo a extremo.
// Uso: npm run seed   (con la plataforma corriendo)
const GATEWAY = process.env.GATEWAY_URL ?? 'http://localhost:8080';

async function call(method, path, body, rol = 'GERENTE', actor = 'seed.script') {
  const res = await fetch(`${GATEWAY}/api${path}`, {
    method,
    headers: { 'content-type': 'application/json', 'x-role': rol, 'x-actor': actor },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`${method} ${path} → ${res.status}: ${data?.error?.message}`);
  return data;
}

const asesor = (m, p, b) => call(m, p, b, 'ASESOR', 'asesor.bogota');
const cajero = (m, p, b) => call(m, p, b, 'CAJERO', 'cajero.medellin');
const analista = (m, p, b) => call(m, p, b, 'ANALISTA_CREDITO', 'analista.credito');

const CLIENTES = [
  { tipo: 'PERSONA', tipoDocumento: 'CC', numeroDocumento: '1020304050', nombre: 'Laura Martínez Rojas', email: 'laura.martinez@correo.co', telefono: '3104567890', ciudad: 'Bogotá', ingresosMensuales: 8_500_000 },
  { tipo: 'PERSONA', tipoDocumento: 'CC', numeroDocumento: '71234567', nombre: 'Andrés Felipe Gómez', email: 'andres.gomez@correo.co', telefono: '3157778899', ciudad: 'Medellín', ingresosMensuales: 3_200_000 },
  { tipo: 'EMPRESA', tipoDocumento: 'NIT', numeroDocumento: '900123456-7', nombre: 'Comercializadora del Caribe SAS', email: 'tesoreria@caribe.co', telefono: '6053456789', ciudad: 'Barranquilla', ingresosMensuales: 120_000_000 },
  { tipo: 'PERSONA', tipoDocumento: 'CC', numeroDocumento: '1098765432', nombre: 'Valentina Ospina', email: 'vospina@correo.co', telefono: '3001112233', ciudad: 'Bucaramanga', ingresosMensuales: 1_400_000 },
  { tipo: 'PERSONA', tipoDocumento: 'CC', numeroDocumento: '99999999', nombre: 'Persona Sancionada Demo', email: 'demo@correo.co', telefono: '3000000000', ciudad: 'Cali', ingresosMensuales: 5_000_000 },
];

const log = (msg) => console.log(`  ✓ ${msg}`);

async function main() {
  console.log(`Cargando datos demo en ${GATEWAY} ...`);
  const health = await fetch(`${GATEWAY}/api/health`).then((r) => r.json());
  if (health.estado !== 'UP') console.warn('  ! Algunos servicios no están arriba:', health.servicios.filter((s) => s.estado !== 'UP').map((s) => s.servicio));

  // UC-001 Registro + KYC
  const clientes = [];
  for (const c of CLIENTES) {
    const creado = await asesor('POST', '/clientes', c);
    const kyc = await asesor('POST', `/clientes/${creado.id}/kyc`);
    clientes.push(kyc);
    log(`Cliente ${kyc.nombre} → KYC ${kyc.estadoKyc}`);
  }
  const [laura, andres, caribe, valentina] = clientes;

  // UC-002/003 Apertura de cuentas
  const ahorroLaura = await asesor('POST', '/cuentas', { clienteId: laura.id, tipo: 'AHORRO', montoInicial: 2_500_000 });
  const corrienteLaura = await asesor('POST', '/cuentas', { clienteId: laura.id, tipo: 'CORRIENTE', montoInicial: 1_000_000 });
  const ahorroAndres = await asesor('POST', '/cuentas', { clienteId: andres.id, tipo: 'AHORRO', montoInicial: 400_000 });
  const corrienteCaribe = await asesor('POST', '/cuentas', { clienteId: caribe.id, tipo: 'CORRIENTE', montoInicial: 45_000_000 });
  const ahorroValentina = await asesor('POST', '/cuentas', { clienteId: valentina.id, tipo: 'AHORRO', montoInicial: 150_000 });
  log('5 cuentas abiertas (ahorro y corriente)');

  // UC-010 Operaciones de caja y transferencias
  await cajero('POST', `/cuentas/${ahorroLaura.id}/depositos`, { monto: 1_200_000, canal: 'OFICINA' });
  await cajero('POST', `/cuentas/${corrienteLaura.id}/retiros`, { monto: 300_000, canal: 'OFICINA' });
  await cajero('POST', '/cuentas/transferencias', { cuentaOrigenId: ahorroLaura.id, cuentaDestinoId: ahorroAndres.id, monto: 250_000 });
  await cajero('POST', `/cuentas/${corrienteCaribe.id}/depositos`, { monto: 18_000_000, canal: 'OFICINA' }); // dispara alerta AML (≥10M)
  log('Depósitos, retiro con GMF, transferencia y depósito en efectivo de alto valor');

  // UC-004 CDT
  const cdt = await asesor('POST', '/cdts', { cuentaOrigenId: ahorroLaura.id, monto: 2_000_000, plazoDias: 360 });
  log(`CDT ${cdt.numero} por $2.000.000 a 360 días (${(cdt.tasaEA * 100).toFixed(1)}% EA)`);

  // UC-006/007/008/009 Créditos
  const vehiculo = await asesor('POST', '/creditos', { clienteId: laura.id, tipo: 'VEHICULAR', monto: 60_000_000, plazoMeses: 60 });
  const evVeh = await analista('POST', `/creditos/${vehiculo.id}/evaluacion`);
  log(`Crédito vehicular ${vehiculo.numero}: ${evVeh.estado} (score ${evVeh.evaluacion.score})`);
  await call('POST', `/creditos/${vehiculo.id}/desembolso`, { cuentaId: ahorroLaura.id });
  await cajero('POST', `/creditos/${vehiculo.id}/pagos`, { cuentaId: ahorroLaura.id });
  await cajero('POST', `/creditos/${vehiculo.id}/pagos`, {});
  log('Desembolso a cuenta de ahorro y pago de 2 cuotas (débito automático y caja)');

  const educativo = await asesor('POST', '/creditos', { clienteId: andres.id, tipo: 'EDUCATIVO', monto: 12_000_000, plazoMeses: 36 });
  const evEdu = await analista('POST', `/creditos/${educativo.id}/evaluacion`);
  log(`Crédito educativo ${educativo.numero}: ${evEdu.estado} (score ${evEdu.evaluacion.score})`);

  const libre = await asesor('POST', '/creditos', { clienteId: valentina.id, tipo: 'LIBRE_INVERSION', monto: 25_000_000, plazoMeses: 24 });
  const evLib = await analista('POST', `/creditos/${libre.id}/evaluacion`);
  log(`Crédito libre inversión ${libre.numero}: ${evLib.estado} — ${evLib.evaluacion.motivos.join('; ')}`);
  void ahorroValentina;

  // Proceso batch de intereses
  const liq = await call('POST', '/cuentas/procesos/liquidar-intereses', { dias: 30 });
  log(`Intereses liquidados en ${liq.cuentasLiquidadas} cuentas de ahorro`);

  // Esperar la entrega asíncrona de eventos y verificar consistencia
  await new Promise((r) => setTimeout(r, 1500));
  const balance = await call('GET', '/contabilidad/balance', undefined, 'DIRECTOR_FINANCIERO');
  const integridad = await call('GET', '/auditoria/integridad', undefined, 'AUDITOR');
  const alertas = await call('GET', '/riesgos/alertas', undefined, 'OFICIAL_RIESGOS');
  console.log('\nResumen:');
  console.log(`  Balance de comprobación cuadrado: ${balance.cuadrado} (débitos = créditos = ${balance.totalDebitos})`);
  console.log(`  Bitácora de auditoría íntegra: ${integridad.integra} (${integridad.registrosVerificados} registros)`);
  console.log(`  Alertas de riesgo generadas: ${alertas.length}`);
  console.log('\nListo. Abra http://localhost:5173');
}

main().catch((e) => {
  console.error('Error cargando datos demo:', e.message);
  process.exit(1);
});
