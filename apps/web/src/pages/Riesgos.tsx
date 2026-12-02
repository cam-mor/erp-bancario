import { api, fecha } from '../api';
import { Badge, Card, Empty, Stat, useAction, useApi } from '../components/ui';

interface Alerta {
  id: string;
  tipo: string;
  nivel: string;
  regla: string;
  descripcion: string;
  clienteId?: string;
  estado: string;
  fecha: string;
  cierre?: { por: string; observacion: string };
}
interface Indicadores {
  total: number;
  abiertas: number;
  porNivel: Record<'ALTO' | 'MEDIO' | 'BAJO', number>;
}

export function Riesgos() {
  const alertas = useApi<Alerta[]>('/riesgos/alertas');
  const ind = useApi<Indicadores>('/riesgos/indicadores');
  const { run, busy, banner } = useAction();

  const cerrar = async (a: Alerta) => {
    await run(() => api.post(`/riesgos/alertas/${a.id}/cierre`, { observacion: 'Revisada y documentada por el oficial de riesgos' }), `Alerta ${a.regla} cerrada`);
    void Promise.all([alertas.reload(), ind.reload()]);
  };

  return (
    <div className="grid">
      {banner}
      <div className="stats">
        <Stat label="Alertas totales" value={ind.data?.total ?? '—'} />
        <Stat label="Abiertas" value={ind.data?.abiertas ?? '—'} />
        <Stat label="Riesgo alto" value={ind.data?.porNivel.ALTO ?? '—'} hint="posible lavado / fraude" />
        <Stat label="Riesgo medio" value={ind.data?.porNivel.MEDIO ?? '—'} hint="reporte UIAF / validación" />
      </div>
      <Card title="UC-013 · Monitoreo transaccional (AML / fraude)" actions={<button onClick={() => Promise.all([alertas.reload(), ind.reload()])}>Actualizar</button>}>
        {alertas.error && <Empty>{alertas.error}</Empty>}
        {alertas.data?.length === 0 && <Empty>Sin alertas. Un depósito en efectivo ≥ 10.000.000 COP genera una alerta AML.</Empty>}
        {alertas.data && alertas.data.length > 0 && (
          <table>
            <thead>
              <tr>
                <th>Fecha</th>
                <th>Regla</th>
                <th>Tipo</th>
                <th>Nivel</th>
                <th>Descripción</th>
                <th>Estado</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {alertas.data.map((a) => (
                <tr key={a.id}>
                  <td>{fecha(a.fecha)}</td>
                  <td>
                    <code>{a.regla}</code>
                  </td>
                  <td>{a.tipo}</td>
                  <td>
                    <Badge value={a.nivel} />
                  </td>
                  <td>
                    {a.descripcion}
                    {a.cierre && <small className="block">Cerrada por {a.cierre.por}</small>}
                  </td>
                  <td>
                    <Badge value={a.estado} />
                  </td>
                  <td>
                    {a.estado === 'ABIERTA' && (
                      <button disabled={busy} onClick={() => cerrar(a)}>
                        Cerrar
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
