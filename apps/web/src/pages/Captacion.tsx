import { useState } from 'react';
import { api, cop, fecha, pct } from '../api';
import { Badge, Card, Empty, Field, useAction, useApi } from '../components/ui';
import type { Cliente } from './Clientes';

interface Cuenta {
  id: string;
  numero: string;
  clienteId: string;
  tipo: string;
  saldo: number;
  saldoDisponible: number;
  estado: string;
  tasaInteresEA: number;
}
interface Movimiento {
  id: string;
  tipo: string;
  naturaleza: string;
  monto: number;
  saldoResultante: number;
  descripcion: string;
  fecha: string;
}
interface Cdt {
  id: string;
  numero: string;
  clienteId: string;
  monto: number;
  plazoDias: number;
  tasaEA: number;
  fechaVencimiento: string;
  estado: string;
  liquidacion: { interesBruto: number; retencion: number; totalAPagar: number };
}

export function Captacion() {
  const clientes = useApi<Cliente[]>('/clientes');
  const cuentas = useApi<Cuenta[]>('/cuentas');
  const cdts = useApi<Cdt[]>('/cdts');
  const { run, busy, banner } = useAction();

  const [apertura, setApertura] = useState({ clienteId: '', tipo: 'AHORRO', montoInicial: '' });
  const [op, setOp] = useState({ cuentaId: '', tipo: 'depositos', monto: '', destinoId: '' });
  const [cdt, setCdt] = useState({ cuentaOrigenId: '', monto: '', plazoDias: '360' });
  const [detalle, setDetalle] = useState<(Cuenta & { movimientos: Movimiento[] }) | null>(null);

  const nombre = (id: string) => clientes.data?.find((c) => c.id === id)?.nombre ?? id.slice(0, 8);
  const habilitados = (clientes.data ?? []).filter((c) => c.estadoKyc === 'APROBADO');
  const recargar = () => Promise.all([cuentas.reload(), cdts.reload()]);

  const verDetalle = async (id: string) => {
    const r = await run(() => api.get<Cuenta & { movimientos: Movimiento[] }>(`/cuentas/${id}`));
    if (r) setDetalle(r);
  };

  const abrir = async () => {
    await run(
      () => api.post<Cuenta>('/cuentas', { ...apertura, montoInicial: Number(apertura.montoInicial || 0) }),
      (c) => `Cuenta ${c.tipo} ${c.numero} abierta`,
    );
    void recargar();
  };

  const operar = async () => {
    const monto = Number(op.monto);
    if (op.tipo === 'transferencias') {
      await run(() => api.post('/cuentas/transferencias', { cuentaOrigenId: op.cuentaId, cuentaDestinoId: op.destinoId, monto }), 'Transferencia realizada');
    } else {
      await run(
        () => api.post<{ gmf?: number }>(`/cuentas/${op.cuentaId}/${op.tipo}`, { monto, canal: 'OFICINA' }),
        (r) => `Operación registrada${r.gmf ? ` (GMF 4x1000: ${cop(r.gmf)})` : ''}`,
      );
    }
    await recargar();
    if (detalle?.id === op.cuentaId) void verDetalle(op.cuentaId);
  };

  const constituir = async () => {
    await run(() => api.post<Cdt>('/cdts', { ...cdt, monto: Number(cdt.monto), plazoDias: Number(cdt.plazoDias) }), (c) => `CDT ${c.numero} constituido a ${pct(c.tasaEA)} EA`);
    void recargar();
  };

  const redimir = async (c: Cdt) => {
    await run(() => api.post(`/cdts/${c.id}/redencion`, { fechaSimulada: c.fechaVencimiento }), `CDT ${c.numero} redimido (fecha simulada de vencimiento)`);
    void recargar();
  };

  const liquidar = async () => {
    await run(() => api.post<{ cuentasLiquidadas: number; total: number }>('/cuentas/procesos/liquidar-intereses', { dias: 30 }), (r) => `Intereses de 30 días liquidados en ${r.cuentasLiquidadas} cuentas: ${cop(r.total)}`);
    void recargar();
  };

  const opcionesCuenta = (cuentas.data ?? []).map((c) => (
    <option key={c.id} value={c.id}>
      {c.numero} · {c.tipo} · {nombre(c.clienteId)} · {cop(c.saldo)}
    </option>
  ));

  return (
    <div className="grid">
      {banner}
      <div className="grid three">
        <Card title="UC-002/003 · Abrir cuenta">
          <div className="form">
            <Field label="Cliente (KYC aprobado)">
              <select value={apertura.clienteId} onChange={(e) => setApertura({ ...apertura, clienteId: e.target.value })}>
                <option value="">Seleccione…</option>
                {habilitados.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nombre}
                  </option>
                ))}
              </select>
            </Field>
            <div className="row">
              <Field label="Producto">
                <select value={apertura.tipo} onChange={(e) => setApertura({ ...apertura, tipo: e.target.value })}>
                  <option value="AHORRO">Cuenta de ahorro (4.5% EA)</option>
                  <option value="CORRIENTE">Cuenta corriente (sobregiro 2M)</option>
                </select>
              </Field>
              <Field label="Depósito inicial">
                <input type="number" min="0" value={apertura.montoInicial} onChange={(e) => setApertura({ ...apertura, montoInicial: e.target.value })} />
              </Field>
            </div>
            <button className="primary" disabled={busy || !apertura.clienteId} onClick={abrir}>
              Abrir cuenta
            </button>
          </div>
        </Card>

        <Card title="UC-010 · Depósitos, retiros y transferencias">
          <div className="form">
            <Field label="Operación">
              <select value={op.tipo} onChange={(e) => setOp({ ...op, tipo: e.target.value })}>
                <option value="depositos">Depósito</option>
                <option value="retiros">Retiro</option>
                <option value="transferencias">Transferencia</option>
              </select>
            </Field>
            <Field label={op.tipo === 'transferencias' ? 'Cuenta origen' : 'Cuenta'}>
              <select value={op.cuentaId} onChange={(e) => setOp({ ...op, cuentaId: e.target.value })}>
                <option value="">Seleccione…</option>
                {opcionesCuenta}
              </select>
            </Field>
            {op.tipo === 'transferencias' && (
              <Field label="Cuenta destino">
                <select value={op.destinoId} onChange={(e) => setOp({ ...op, destinoId: e.target.value })}>
                  <option value="">Seleccione…</option>
                  {opcionesCuenta}
                </select>
              </Field>
            )}
            <Field label="Monto (COP)">
              <input type="number" min="1" value={op.monto} onChange={(e) => setOp({ ...op, monto: e.target.value })} />
            </Field>
            <button className="primary" disabled={busy || !op.cuentaId || !op.monto} onClick={operar}>
              Ejecutar
            </button>
          </div>
        </Card>

        <Card title="UC-004 · Constituir CDT">
          <div className="form">
            <Field label="Cuenta de origen">
              <select value={cdt.cuentaOrigenId} onChange={(e) => setCdt({ ...cdt, cuentaOrigenId: e.target.value })}>
                <option value="">Seleccione…</option>
                {opcionesCuenta}
              </select>
            </Field>
            <div className="row">
              <Field label="Monto (mín. 500.000)">
                <input type="number" min="500000" value={cdt.monto} onChange={(e) => setCdt({ ...cdt, monto: e.target.value })} />
              </Field>
              <Field label="Plazo">
                <select value={cdt.plazoDias} onChange={(e) => setCdt({ ...cdt, plazoDias: e.target.value })}>
                  <option value="90">90 días · 9.5% EA</option>
                  <option value="180">180 días · 10% EA</option>
                  <option value="360">360 días · 10.5% EA</option>
                  <option value="540">540 días · 11% EA</option>
                </select>
              </Field>
            </div>
            <button className="primary" disabled={busy || !cdt.cuentaOrigenId || !cdt.monto} onClick={constituir}>
              Constituir CDT
            </button>
          </div>
        </Card>
      </div>

      <Card
        title="UC-005 · Cuentas, saldos y movimientos"
        actions={
          <div className="actions">
            <button onClick={liquidar} disabled={busy}>
              Liquidar intereses (30 días)
            </button>
            <button onClick={recargar}>Actualizar</button>
          </div>
        }
      >
        {cuentas.error && <Empty>{cuentas.error}</Empty>}
        {cuentas.data?.length === 0 && <Empty>No hay cuentas abiertas.</Empty>}
        {cuentas.data && cuentas.data.length > 0 && (
          <table>
            <thead>
              <tr>
                <th>Número</th>
                <th>Titular</th>
                <th>Tipo</th>
                <th>Saldo</th>
                <th>Disponible</th>
                <th>Estado</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {cuentas.data.map((c) => (
                <tr key={c.id}>
                  <td>
                    <code>{c.numero}</code>
                  </td>
                  <td>{nombre(c.clienteId)}</td>
                  <td>{c.tipo}</td>
                  <td className={c.saldo < 0 ? 'neg' : ''}>{cop(c.saldo)}</td>
                  <td>{cop(c.saldoDisponible)}</td>
                  <td>
                    <Badge value={c.estado} />
                  </td>
                  <td>
                    <button onClick={() => verDetalle(c.id)}>Movimientos</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {detalle && (
          <div className="detalle">
            <h3>
              Extracto cuenta {detalle.numero} — saldo {cop(detalle.saldo)}
            </h3>
            <table>
              <thead>
                <tr>
                  <th>Fecha</th>
                  <th>Tipo</th>
                  <th>Descripción</th>
                  <th>Valor</th>
                  <th>Saldo</th>
                </tr>
              </thead>
              <tbody>
                {detalle.movimientos.map((m) => (
                  <tr key={m.id}>
                    <td>{fecha(m.fecha)}</td>
                    <td>{m.tipo}</td>
                    <td>{m.descripcion}</td>
                    <td className={m.naturaleza === 'DEBITO' ? 'neg' : 'pos'}>
                      {m.naturaleza === 'DEBITO' ? '-' : '+'}
                      {cop(m.monto)}
                    </td>
                    <td>{cop(m.saldoResultante)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card title="CDT constituidos">
        {cdts.data?.length === 0 && <Empty>No hay CDT constituidos.</Empty>}
        {cdts.data && cdts.data.length > 0 && (
          <table>
            <thead>
              <tr>
                <th>Número</th>
                <th>Titular</th>
                <th>Monto</th>
                <th>Plazo</th>
                <th>Tasa EA</th>
                <th>Interés bruto</th>
                <th>Retención</th>
                <th>Total a pagar</th>
                <th>Vence</th>
                <th>Estado</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {cdts.data.map((c) => (
                <tr key={c.id}>
                  <td>
                    <code>{c.numero}</code>
                  </td>
                  <td>{nombre(c.clienteId)}</td>
                  <td>{cop(c.monto)}</td>
                  <td>{c.plazoDias} d</td>
                  <td>{pct(c.tasaEA)}</td>
                  <td>{cop(c.liquidacion.interesBruto)}</td>
                  <td>{cop(c.liquidacion.retencion)}</td>
                  <td>{cop(c.liquidacion.totalAPagar)}</td>
                  <td>{c.fechaVencimiento.slice(0, 10)}</td>
                  <td>
                    <Badge value={c.estado} />
                  </td>
                  <td>
                    {c.estado === 'ACTIVO' && (
                      <button disabled={busy} onClick={() => redimir(c)}>
                        Redimir
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
    </div>
  );
}
