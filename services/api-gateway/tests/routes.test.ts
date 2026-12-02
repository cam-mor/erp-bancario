import { test } from 'node:test';
import assert from 'node:assert/strict';
import { autorizado, resolverRuta } from '../src/config/routes';

test('resuelve el microservicio destino por prefijo', () => {
  assert.equal(resolverRuta('/api/cuentas/123')?.servicio, 'captacion');
  assert.equal(resolverRuta('/api/cdts')?.servicio, 'captacion');
  assert.equal(resolverRuta('/api/creditos/1/evaluacion')?.servicio, 'colocacion');
  assert.equal(resolverRuta('/api/internal/cuentas/1/desembolsos'), undefined);
});

test('RBAC: solo roles autorizados pueden escribir o leer', () => {
  const clientes = resolverRuta('/api/clientes')!;
  assert.equal(autorizado(clientes, 'POST', 'ASESOR'), true);
  assert.equal(autorizado(clientes, 'POST', 'CLIENTE'), false);
  const auditoria = resolverRuta('/api/auditoria/registros')!;
  assert.equal(autorizado(auditoria, 'GET', 'AUDITOR'), true);
  assert.equal(autorizado(auditoria, 'GET', 'CAJERO'), false);
});
