import { Fragment, useState } from 'react';
import { fecha } from '../api';
import { Badge, Card, Empty, useApi } from '../components/ui';

interface Registro {
  secuencia: number;
  eventoId: string;
  tipo: string;
  servicio: string;
  aggregateId: string;
  actor: string;
  fechaEvento: string;
  hashAnterior: string;
  hash: string;
  payload: Record<string, unknown>;
}
interface Integridad {
  integra: boolean;
  registrosVerificados: number;
  primerRegistroInvalido?: number;
  verificadoEn: string;
}

export function Auditoria() {
  const [filtro, setFiltro] = useState('');
  const registros = useApi<Registro[]>(`/auditoria/registros${filtro ? `?aggregateId=${encodeURIComponent(filtro)}` : ''}`);
  const integridad = useApi<Integridad>('/auditoria/integridad');
  const [abierto, setAbierto] = useState<number | null>(null);

  return (
    <div className="grid">
      <Card
        title="UC-019 · Integridad de la bitácora (cadena SHA-256)"
        actions={<button onClick={integridad.reload}>Verificar ahora</button>}
      >
        {integridad.error && <Empty>{integridad.error} (requiere rol Auditor, Gerente o Admin TI)</Empty>}
        {integridad.data && (
          <p>
            <Badge value={integridad.data.integra ? 'APROBADO' : 'RECHAZADO'} /> {integridad.data.registrosVerificados} registros verificados ·{' '}
            {integridad.data.integra ? 'la cadena no ha sido alterada' : `alteración detectada en el registro #${integridad.data.primerRegistroInvalido}`} ·{' '}
            {fecha(integridad.data.verificadoEn)}
          </p>
        )}
      </Card>
      <Card
        title="Trazabilidad de operaciones"
        actions={
          <div className="actions">
            <input placeholder="Filtrar por ID de entidad (aggregateId)" value={filtro} onChange={(e) => setFiltro(e.target.value.trim())} />
            <button onClick={registros.reload}>Actualizar</button>
          </div>
        }
      >
        {registros.data?.length === 0 && <Empty>Sin registros.</Empty>}
        {registros.data && registros.data.length > 0 && (
          <table>
            <thead>
              <tr>
                <th>#</th>
                <th>Evento</th>
                <th>Servicio</th>
                <th>Actor</th>
                <th>Entidad</th>
                <th>Fecha</th>
                <th>Hash</th>
              </tr>
            </thead>
            <tbody>
              {registros.data.map((r) => (
                <Fragment key={r.secuencia}>
                  <tr onClick={() => setAbierto(abierto === r.secuencia ? null : r.secuencia)} className="clickable">
                    <td>{r.secuencia}</td>
                    <td>
                      <code>{r.tipo}</code>
                    </td>
                    <td>{r.servicio}</td>
                    <td>{r.actor}</td>
                    <td>
                      <button className="link" onClick={(e) => (e.stopPropagation(), setFiltro(r.aggregateId))}>
                        {r.aggregateId.slice(0, 8)}…
                      </button>
                    </td>
                    <td>{fecha(r.fechaEvento)}</td>
                    <td title={`anterior: ${r.hashAnterior}`}>
                      <code>{r.hash.slice(0, 16)}…</code>
                    </td>
                  </tr>
                  {abierto === r.secuencia && (
                    <tr>
                      <td colSpan={7}>
                        <pre>{JSON.stringify(r.payload, null, 2)}</pre>
                      </td>
                    </tr>
                  )}
                </Fragment>
              ))}
            </tbody>
          </table>
        )}
      </Card>
    </div>
  );
}
