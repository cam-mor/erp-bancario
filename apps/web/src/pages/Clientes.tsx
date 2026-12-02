import { useState, type FormEvent } from 'react';
import { api, cop } from '../api';
import { Badge, Card, Empty, Field, useAction, useApi } from '../components/ui';

export interface Cliente {
  id: string;
  tipo: string;
  tipoDocumento: string;
  numeroDocumento: string;
  nombre: string;
  email: string;
  telefono: string;
  ciudad: string;
  ingresosMensuales: number;
  estadoKyc: string;
  observacionKyc?: string;
}

const CIUDADES = ['Bogotá', 'Medellín', 'Cali', 'Barranquilla', 'Bucaramanga'];
const VACIO = { tipo: 'PERSONA', tipoDocumento: 'CC', numeroDocumento: '', nombre: '', email: '', telefono: '', ciudad: 'Bogotá', ingresosMensuales: '' };

export function Clientes() {
  const lista = useApi<Cliente[]>('/clientes');
  const { run, busy, banner } = useAction();
  const [form, setForm] = useState(VACIO);
  const set = (k: keyof typeof VACIO) => (e: { target: { value: string } }) => setForm({ ...form, [k]: e.target.value });

  const registrar = async (e: FormEvent) => {
    e.preventDefault();
    const r = await run(
      () => api.post<Cliente>('/clientes', { ...form, ingresosMensuales: Number(form.ingresosMensuales || 0) }),
      (c) => `Cliente ${c.nombre} registrado. Ejecute la verificación KYC para habilitarlo.`,
    );
    if (r) {
      setForm(VACIO);
      void lista.reload();
    }
  };

  const kyc = async (c: Cliente) => {
    await run(() => api.post<Cliente>(`/clientes/${c.id}/kyc`), (r) => `KYC de ${r.nombre}: ${r.estadoKyc} — ${r.observacionKyc ?? ''}`);
    void lista.reload();
  };

  return (
    <div className="grid two">
      <Card title="UC-001 · Registrar cliente (vinculación)">
        <form onSubmit={registrar} className="form">
          <div className="row">
            <Field label="Tipo">
              <select value={form.tipo} onChange={(e) => setForm({ ...form, tipo: e.target.value, tipoDocumento: e.target.value === 'EMPRESA' ? 'NIT' : 'CC' })}>
                <option value="PERSONA">Persona natural</option>
                <option value="EMPRESA">Empresa</option>
              </select>
            </Field>
            <Field label="Documento">
              <select value={form.tipoDocumento} onChange={set('tipoDocumento')}>
                {(form.tipo === 'EMPRESA' ? ['NIT'] : ['CC', 'CE', 'PASAPORTE']).map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </select>
            </Field>
            <Field label="Número">
              <input required value={form.numeroDocumento} onChange={set('numeroDocumento')} placeholder="1020304050" />
            </Field>
          </div>
          <Field label={form.tipo === 'EMPRESA' ? 'Razón social' : 'Nombre completo'}>
            <input required value={form.nombre} onChange={set('nombre')} />
          </Field>
          <div className="row">
            <Field label="Email">
              <input required type="email" value={form.email} onChange={set('email')} />
            </Field>
            <Field label="Teléfono">
              <input required value={form.telefono} onChange={set('telefono')} />
            </Field>
          </div>
          <div className="row">
            <Field label="Ciudad">
              <select value={form.ciudad} onChange={set('ciudad')}>
                {CIUDADES.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </Field>
            <Field label="Ingresos mensuales (COP)">
              <input type="number" min="0" value={form.ingresosMensuales} onChange={set('ingresosMensuales')} />
            </Field>
          </div>
          <button className="primary" disabled={busy}>
            Registrar cliente
          </button>
          <p className="hint">Documentos 99999999, 88888888 y 77777777 están en la lista restrictiva simulada (KYC rechazado).</p>
        </form>
        {banner}
      </Card>

      <Card title="Clientes registrados" actions={<button onClick={lista.reload}>Actualizar</button>}>
        {lista.error && <Empty>{lista.error}</Empty>}
        {lista.data?.length === 0 && <Empty>No hay clientes registrados.</Empty>}
        {lista.data && lista.data.length > 0 && (
          <table>
            <thead>
              <tr>
                <th>Cliente</th>
                <th>Documento</th>
                <th>Ciudad</th>
                <th>Ingresos</th>
                <th>KYC</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {lista.data.map((c) => (
                <tr key={c.id}>
                  <td>
                    {c.nombre}
                    <small className="block">{c.tipo}</small>
                  </td>
                  <td>
                    {c.tipoDocumento} {c.numeroDocumento}
                  </td>
                  <td>{c.ciudad}</td>
                  <td>{cop(c.ingresosMensuales)}</td>
                  <td title={c.observacionKyc}>
                    <Badge value={c.estadoKyc} />
                  </td>
                  <td>
                    {c.estadoKyc === 'PENDIENTE' && (
                      <button disabled={busy} onClick={() => kyc(c)}>
                        Verificar KYC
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
