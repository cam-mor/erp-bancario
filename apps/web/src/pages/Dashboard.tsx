import { Badge, Card, Empty, Stat, useApi } from '../components/ui';
import { cop, fecha } from '../api';

interface Health {
  estado: string;
  servicios: { servicio: string; estado: string; latenciaMs: number }[];
}

export function Dashboard() {
  const health = useApi<Health>('/health');
  const clientes = useApi<unknown[]>('/clientes');
  const cuentas = useApi<{ saldo: number }[]>('/cuentas');
  const creditos = useApi<{ estado: string; saldoCapital: number }[]>('/creditos');
  const cdts = useApi<{ monto: number; estado: string }[]>('/cdts');
  const eventos = useApi<{ evento: { id: string; type: string; source: string; actor: string; occurredAt: string }; entregas: { suscriptor: string; estado: string }[] }[]>('/eventos?limite=15');

  const captaciones = (cuentas.data ?? []).reduce((s, c) => s + c.saldo, 0) + (cdts.data ?? []).filter((c) => c.estado === 'ACTIVO').reduce((s, c) => s + c.monto, 0);
  const cartera = (creditos.data ?? []).reduce((s, c) => s + (c.saldoCapital ?? 0), 0);

  return (
    <div className="grid">
      <div className="stats">
        <Stat label="Clientes" value={clientes.data?.length ?? '—'} hint="personas y empresas" />
        <Stat label="Cuentas" value={cuentas.data?.length ?? '—'} hint="ahorro y corriente" />
        <Stat label="Total captaciones" value={cop(captaciones)} hint="cuentas + CDT activos" />
        <Stat label="Cartera de créditos" value={cop(cartera)} hint={`${creditos.data?.length ?? 0} créditos`} />
      </div>

      <Card title="Estado de la plataforma (observabilidad)" actions={<button onClick={health.reload}>Actualizar</button>}>
        {health.data ? (
          <table>
            <thead>
              <tr>
                <th>Microservicio</th>
                <th>Estado</th>
                <th>Latencia</th>
              </tr>
            </thead>
            <tbody>
              {health.data.servicios.map((s) => (
                <tr key={s.servicio}>
                  <td>{s.servicio}</td>
                  <td>
                    <Badge value={s.estado} />
                  </td>
                  <td>{s.latenciaMs} ms</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <Empty>{health.error ?? 'Cargando...'}</Empty>
        )}
      </Card>

      <Card title="Bus de eventos transaccionales" actions={<button onClick={eventos.reload}>Actualizar</button>}>
        {eventos.error && <Empty>{eventos.error} (requiere rol Gerente, Auditor o Admin TI)</Empty>}
        {eventos.data && eventos.data.length === 0 && <Empty>Aún no hay eventos. Ejecute "npm run seed" o registre operaciones.</Empty>}
        {eventos.data && eventos.data.length > 0 && (
          <table>
            <thead>
              <tr>
                <th>Evento</th>
                <th>Origen</th>
                <th>Actor</th>
                <th>Fecha</th>
                <th>Entregas</th>
              </tr>
            </thead>
            <tbody>
              {eventos.data.map(({ evento, entregas }) => (
                <tr key={evento.id}>
                  <td>
                    <code>{evento.type}</code>
                  </td>
                  <td>{evento.source}</td>
                  <td>{evento.actor}</td>
                  <td>{fecha(evento.occurredAt)}</td>
                  <td>{entregas.map((e) => `${e.suscriptor}:${e.estado === 'ENTREGADO' ? '✓' : '✗'}`).join(' ')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
    </div>
  );
}
