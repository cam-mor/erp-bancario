import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cuotaFija, generarPlanPagos } from '../src/domain/amortizacion';
import { Credito } from '../src/domain/credito';

const solicitud = {
  id: '1',
  numero: 'CR-1',
  clienteId: 'c',
  tipo: 'LIBRE_INVERSION' as const,
  monto: 10_000_000,
  plazoMeses: 24,
  ingresosMensuales: 5_000_000,
};

test('el plan de pagos francés termina con saldo cero y suma el capital', () => {
  const plan = generarPlanPagos(10_000_000, 0.22, 24);
  assert.equal(plan.length, 24);
  assert.equal(plan.at(-1)?.saldo, 0);
  const capital = plan.reduce((s, c) => s + c.abonoCapital, 0);
  assert.ok(Math.abs(capital - 10_000_000) < 0.01);
});

test('la cuota fija es constante salvo el ajuste final', () => {
  const plan = generarPlanPagos(10_000_000, 0.22, 24);
  const cuota = cuotaFija(10_000_000, 0.22, 24);
  assert.ok(plan.slice(0, -1).every((c) => Math.abs(c.valorCuota - cuota) < 0.02));
});

test('valida montos y plazos por producto', () => {
  assert.throws(() => Credito.solicitar({ ...solicitud, tipo: 'HIPOTECARIO', plazoMeses: 24 }), /monto|plazo/);
});

test('aprueba si el score y la capacidad de pago cumplen la política', () => {
  const c = Credito.solicitar(solicitud);
  const ev = c.evaluar({ score: 720, nivelRiesgo: 'MEDIO' }, 'analista');
  assert.equal(ev.decision, 'APROBADO');
  assert.equal(c.estado, 'APROBADO');
});

test('rechaza si la cuota supera el 40% de los ingresos', () => {
  const c = Credito.solicitar({ ...solicitud, ingresosMensuales: 1_000_000 });
  const ev = c.evaluar({ score: 800, nivelRiesgo: 'BAJO' }, 'analista');
  assert.equal(ev.decision, 'RECHAZADO');
});

test('no se puede desembolsar un crédito no aprobado', () => {
  const c = Credito.solicitar(solicitud);
  assert.throws(() => c.desembolsar('cuenta'), /aprobados/);
});

test('pagar todas las cuotas deja el crédito PAGADO', () => {
  const c = Credito.solicitar({ ...solicitud, plazoMeses: 6 });
  c.evaluar({ score: 800, nivelRiesgo: 'BAJO' }, 'a');
  c.desembolsar('cuenta');
  for (let i = 0; i < 6; i++) c.pagarCuota();
  assert.equal(c.estado, 'PAGADO');
  assert.equal(c.toJSON().saldoCapital, 0);
});
