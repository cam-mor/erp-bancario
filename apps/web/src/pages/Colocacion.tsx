import { useState } from 'react';
import { api, cop, pct } from '../api';
import { Badge, Card, Empty, Field, useAction, useApi } from '../components/ui';
import type { Cliente } from './Clientes';

interface Cuota {
  numero: number;
  fechaVencimiento: string;
  valorCuota: number;
  interes: number;
  abonoCapital: number;
  saldo: number;
  estado: string;
}
interface Credito {
  id: string;
  numero: string;
  clienteId: string;
  tipo: string;
  monto: number;
  plazoMeses: number;
  tasaEA: number;
  cuotaMensual: number;
  estado: string;
  saldoCapital: number;
  cuotasPagadas?: number;
  cuotasPendientes?: number;
  cuentaDesembolsoId?: string;
  evaluacion?: { score: number; nivelRiesgo: string; relacionCuotaIngreso: number; decision: string; motivos: string[] };
  planPagos?: Cuota[];
}
interface Simulacion {
  producto: string;
  tasaEA: number;
  cuotaMensual: number;
  totalIntereses: number;
  planPagos: Cuota[];
}
interface Cuenta {
  id: string;
  numero: string;
  clienteId: string;
  tipo: string;
}

const PRODUCTOS = [
  { id: 'HIPOTECARIO', nombre: 'Hipotecario · 12.5% EA · 60-360 meses' },
  { id: 'VEHICULAR', nombre: 'Vehicular · 16.5% EA · 12-84 meses' },
  { id: 'EDUCATIVO', nombre: 'Educativo · 14% EA · 6-60 meses' },
  { id: 'LIBRE_INVERSION', nombre: 'Libre inversión · 22% EA · 6-72 meses' },
];

export function Colocacion() {
  const clientes = useApi<Cliente[]>('/clientes');
  const creditos = useApi<Credito[]>('/creditos');
  const cuentas = useApi<Cuenta[]>('/cuentas');
  const { run, busy, banner } = useAction();

  const [form, setForm] = useState({ clienteId: '', tipo: 'LIBRE_INVERSION', monto: '20000000', plazoMeses: '36' });
  const [sim, setSim] = useState<Simulacion | null>(null);
  const [detalle, setDetalle] = useState<Credito | null>(null);
  const [cuentaSel, setCuentaSel] = useState<Record<string, string>>({});

  const nombre = (id: string) => clientes.data?.find((c) => c.id === id)?.nombre ?? id.slice(0, 8);
  const cuentasDe = (clienteId: string) => (cuentas.data ?? []).filter((c) => c.clienteId === clienteId);
  const body = () => ({ ...form, monto: Number(form.monto), plazoMeses: Number(form.plazoMeses) });

  const recargar = async (id?: string) => {
    await Promise.all([creditos.reload(), cuentas.reload()]);
    const ver = id ?? detalle?.id;
    if (ver) {
      const d = await api.get<Credito>(`/creditos/${ver}`).catch(() => null);
      if (d) setDetalle(d);
    }
  };

  const simular = async () => {
    const r = await run(() => api.post<Simulacion>('/creditos/simulacion', body()));
    if (r) setSim(r);
  };
  const solicitar = async () => {
    const r = await run(() => api.post<Credito>('/creditos', body()), (c) => `Solicitud ${c.numero} radicada. Pendiente de evaluación por el analista.`);
    if (r) void recargar(r.id);
  };
  const evaluar = async (c: Credito) => {
    await run(() => api.post<Credito>(`/creditos/${c.id}/evaluacion`), (r) => `Crédito ${r.numero}: ${r.estado} (score ${r.evaluacion?.score}) — ${r.evaluacion?.motivos.join('; ')}`);
    void recargar(c.id);
  };
  const desembolsar = async (c: Credito) => {
    await run(() => api.post(`/creditos/${c.id}/desembolso`, { cuentaId: cuentaSel[c.id] ?? cuentasDe(c.clienteId)[0]?.id }), `Crédito ${c.numero} desembolsado`);
    void recargar(c.id);
  };
  const pagar = async (c: Credito, debito: boolean) => {
    await run(
      () => api.post<{ cuota: Cuota }>(`/creditos/${c.id}/pagos`, { cuentaId: debito ? (cuentaSel[c.id] ?? c.cuentaDesembolsoId) : undefined }),
      (r) => `Cuota ${r.cuota.numero} pagada: ${cop(r.cuota.valorCuota)} (capital ${cop(r.cuota.abonoCapital)}, interés ${cop(r.cuota.interes)})`,
    );
    void recargar(c.id);
  };

  const plan = detalle?.planPagos?.length ? detalle.planPagos : null;

  return (
    <div className="grid">
      {banner}
      <div className="grid two">
        <Card title="UC-006 · Simular y solicitar crédito">
          <div className="form">
            <Field label="Cliente (KYC aprobado)">
              <select value={form.clienteId} onChange={(e) => setForm({ ...form, clienteId: e.target.value })}>
                <option value="">Seleccione…</option>
                {(clientes.data ?? [])
                  .filter((c) => c.estadoKyc === 'APROBADO')
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nombre} · ingresos {cop(c.ingresosMensuales)}
                    </option>
                  ))}
              </select>
            </Field>
            <Field label="Producto">
              <select value={form.tipo} onChange={(e) => setForm({ ...form, tipo: e.target.value })}>
                {PRODUCTOS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.nombre}
                  </option>
                ))}
              </select>
            </Field>
            <div className="row">
              <Field label="Monto (COP)">
                <input type="number" value={form.monto} onChange={(e) => setForm({ ...form, monto: e.target.value })} />
              </Field>
              <Field label="Plazo (meses)">
                <input type="number" value={form.plazoMeses} onChange={(e) => setForm({ ...form, plazoMeses: e.target.value })} />
              </Field>
            </div>
            <div className="actions">
              <button onClick={simular} disabled={busy}>
                Simular
              </button>
              <button className="primary" onClick={solicitar} disabled={busy || !form.clienteId}>
                Radicar solicitud
              </button>
            </div>
          </div>
        </Card>
        <Card title="Resultado de la simulación">
          {!sim && <Empty>Simule un crédito para ver la cuota y la tabla de amortización.</Empty>}
          {sim && (
            <>
              <div className="kv">
                <span>Producto</span>
                <strong>{sim.producto}</strong>
                <span>Tasa</span>
                <strong>{pct(sim.tasaEA)} EA</strong>
                <span>Cuota mensual</span>
                <strong>{cop(sim.cuotaMensual)}</strong>
                <span>Total intereses</span>
                <strong>{cop(sim.totalIntereses)}</strong>
              </div>
              <TablaAmortizacion plan={sim.planPagos.slice(0, 12)} />
              {sim.planPagos.length > 12 && <p className="hint">Mostrando 12 de {sim.planPagos.length} cuotas.</p>}
            </>
          )}
        </Card>
      </div>

      <Card title="UC-007/008/009/011 · Cartera de créditos" actions={<button onClick={() => recargar()}>Actualizar</button>}>
        {creditos.error && <Empty>{creditos.error}</Empty>}
        {creditos.data?.length === 0 && <Empty>No hay créditos radicados.</Empty>}
        {creditos.data && creditos.data.length > 0 && (
          <table>
            <thead>
              <tr>
                <th>Número</th>
                <th>Titular</th>
                <th>Producto</th>
                <th>Monto</th>
                <th>Cuota</th>
                <th>Score</th>
                <th>Saldo capital</th>
                <th>Estado</th>
                <th>Acciones</th>
              </tr>
            </thead>
            <tbody>
              {creditos.data.map((c) => (
                <tr key={c.id} className={detalle?.id === c.id ? 'selected' : ''}>
                  <td>
                    <button className="link" onClick={() => recargar(c.id)}>
                      {c.numero}
                    </button>
                  </td>
                  <td>{nombre(c.clienteId)}</td>
                  <td>
                    {c.tipo}
                    <small className="block">
                      {c.plazoMeses} meses · {pct(c.tasaEA)}
                    </small>
                  </td>
                  <td>{cop(c.monto)}</td>
                  <td>{cop(c.cuotaMensual)}</td>
                  <td>{c.evaluacion ? `${c.evaluacion.score} (${c.evaluacion.nivelRiesgo})` : '—'}</td>
                  <td>{cop(c.saldoCapital)}</td>
                  <td>
                    <Badge value={c.estado} />
                    {c.estado === 'DESEMBOLSADO' && (
                      <small className="block">
                        {c.cuotasPagadas}/{(c.cuotasPagadas ?? 0) + (c.cuotasPendientes ?? 0)} cuotas
                      </small>
                    )}
                  </td>
                  <td className="actions">
                    {c.estado === 'SOLICITADO' && (
                      <button disabled={busy} onClick={() => evaluar(c)}>
                        Evaluar
                      </button>
                    )}
                    {(c.estado === 'APROBADO' || c.estado === 'DESEMBOLSADO') && (
                      <select value={cuentaSel[c.id] ?? ''} onChange={(e) => setCuentaSel({ ...cuentaSel, [c.id]: e.target.value })}>
                        <option value="">{c.estado === 'APROBADO' ? 'Cuenta desembolso…' : 'Cuenta de débito…'}</option>
                        {cuentasDe(c.clienteId).map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.numero} ({a.tipo})
                          </option>
                        ))}
                      </select>
                    )}
                    {c.estado === 'APROBADO' && (
                      <button disabled={busy || cuentasDe(c.clienteId).length === 0} onClick={() => desembolsar(c)}>
                        Desembolsar
                      </button>
                    )}
                    {c.estado === 'DESEMBOLSADO' && (
                      <>
                        <button disabled={busy} onClick={() => pagar(c, true)}>
                          Débito a cuenta
                        </button>
                        <button disabled={busy} onClick={() => pagar(c, false)}>
                          Pago en caja
                        </button>
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {detalle && (
          <div className="detalle">
            <h3>
              Crédito {detalle.numero} · {nombre(detalle.clienteId)} · <Badge value={detalle.estado} />
            </h3>
            {detalle.evaluacion && (
              <p className="hint">
                Evaluación: score {detalle.evaluacion.score}, riesgo {detalle.evaluacion.nivelRiesgo}, cuota/ingreso {pct(detalle.evaluacion.relacionCuotaIngreso)} —{' '}
                {detalle.evaluacion.motivos.join('; ')}
              </p>
            )}
            {plan ? <TablaAmortizacion plan={plan} /> : <Empty>El plan de pagos se genera al desembolsar.</Empty>}
          </div>
        )}
      </Card>
    </div>
  );
}

function TablaAmortizacion({ plan }: { plan: Cuota[] }) {
  return (
    <div className="scroll">
      <table>
        <thead>
          <tr>
            <th>#</th>
            <th>Vence</th>
            <th>Cuota</th>
            <th>Interés</th>
            <th>Capital</th>
            <th>Saldo</th>
            <th>Estado</th>
          </tr>
        </thead>
        <tbody>
          {plan.map((q) => (
            <tr key={q.numero}>
              <td>{q.numero}</td>
              <td>{q.fechaVencimiento}</td>
              <td>{cop(q.valorCuota)}</td>
              <td>{cop(q.interes)}</td>
              <td>{cop(q.abonoCapital)}</td>
              <td>{cop(q.saldo)}</td>
              <td>
                <Badge value={q.estado} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
