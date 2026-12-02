import { cop, fecha } from '../api';
import { Badge, Card, Empty, Stat, useApi } from '../components/ui';

interface Asiento {
  id: string;
  numero: number;
  fecha: string;
  descripcion: string;
  eventoOrigen: { tipo: string; servicio: string };
  partidas: { cuenta: string; nombreCuenta: string; debito: number; credito: number }[];
  totalDebito: number;
}
interface Balance {
  cuentas: { codigo: string; nombre: string; clase: string; debitos: number; creditos: number; saldo: number }[];
  totalDebitos: number;
  totalCreditos: number;
  cuadrado: boolean;
  resumen: { activos: number; pasivos: number; ingresos: number; gastos: number; utilidad: number };
}

export function Contabilidad() {
  const balance = useApi<Balance>('/contabilidad/balance');
  const asientos = useApi<Asiento[]>('/contabilidad/asientos');
  const recargar = () => Promise.all([balance.reload(), asientos.reload()]);

  return (
    <div className="grid">
      {balance.error && <Empty>{balance.error} (requiere rol Director financiero, Gerente, Auditor o Admin TI)</Empty>}
      {balance.data && (
        <div className="stats">
          <Stat label="Activos" value={cop(balance.data.resumen.activos)} hint="caja + cartera" />
          <Stat label="Pasivos" value={cop(balance.data.resumen.pasivos)} hint="depósitos + CDT + impuestos" />
          <Stat label="Utilidad" value={cop(balance.data.resumen.utilidad)} hint="ingresos − gastos por intereses" />
          <Stat label="Cuadre" value={<Badge value={balance.data.cuadrado ? 'APROBADO' : 'RECHAZADO'} />} hint={`Débitos ${cop(balance.data.totalDebitos)}`} />
        </div>
      )}
      <Card title="UC-012 · Balance de comprobación" actions={<button onClick={recargar}>Actualizar</button>}>
        {balance.data?.cuentas.length === 0 && <Empty>Sin movimientos contables.</Empty>}
        {balance.data && balance.data.cuentas.length > 0 && (
          <table>
            <thead>
              <tr>
                <th>Cuenta PUC</th>
                <th>Nombre</th>
                <th>Clase</th>
                <th>Débitos</th>
                <th>Créditos</th>
                <th>Saldo</th>
              </tr>
            </thead>
            <tbody>
              {balance.data.cuentas.map((c) => (
                <tr key={c.codigo}>
                  <td>
                    <code>{c.codigo}</code>
                  </td>
                  <td>{c.nombre}</td>
                  <td>{c.clase}</td>
                  <td>{cop(c.debitos)}</td>
                  <td>{cop(c.creditos)}</td>
                  <td>
                    <strong>{cop(c.saldo)}</strong>
                  </td>
                </tr>
              ))}
              <tr className="total">
                <td colSpan={3}>Totales</td>
                <td>{cop(balance.data.totalDebitos)}</td>
                <td>{cop(balance.data.totalCreditos)}</td>
                <td />
              </tr>
            </tbody>
          </table>
        )}
      </Card>
      <Card title="Libro diario (asientos generados por eventos)">
        {asientos.data?.length === 0 && <Empty>No hay asientos.</Empty>}
        {asientos.data?.map((a) => (
          <div key={a.id} className="asiento">
            <div className="asiento-header">
              <strong>#{a.numero}</strong> {a.descripcion}
              <span className="hint">
                {fecha(a.fecha)} · evento <code>{a.eventoOrigen.tipo}</code> de {a.eventoOrigen.servicio}
              </span>
            </div>
            <table>
              <tbody>
                {a.partidas.map((p, i) => (
                  <tr key={i}>
                    <td className={p.credito > 0 ? 'indent' : ''}>
                      <code>{p.cuenta}</code> {p.nombreCuenta}
                    </td>
                    <td>{p.debito ? cop(p.debito) : ''}</td>
                    <td>{p.credito ? cop(p.credito) : ''}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}
      </Card>
    </div>
  );
}
