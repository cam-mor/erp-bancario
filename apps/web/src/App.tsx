import { useState } from 'react';
import { MODO_DEMO, USUARIOS, setUsuario } from './api';
import { Dashboard } from './pages/Dashboard';
import { Clientes } from './pages/Clientes';
import { Captacion } from './pages/Captacion';
import { Colocacion } from './pages/Colocacion';
import { Riesgos } from './pages/Riesgos';
import { Contabilidad } from './pages/Contabilidad';
import { Auditoria } from './pages/Auditoria';

const MODULOS = [
  { id: 'dashboard', nombre: 'Panel general', icono: '◧', Componente: Dashboard },
  { id: 'clientes', nombre: 'Clientes (CRM)', icono: '👤', Componente: Clientes },
  { id: 'captacion', nombre: 'Captación', icono: '🏦', Componente: Captacion },
  { id: 'colocacion', nombre: 'Colocación', icono: '💳', Componente: Colocacion },
  { id: 'riesgos', nombre: 'Riesgos y AML', icono: '⚠', Componente: Riesgos },
  { id: 'contabilidad', nombre: 'Gestión financiera', icono: '📒', Componente: Contabilidad },
  { id: 'auditoria', nombre: 'Auditoría', icono: '🔒', Componente: Auditoria },
] as const;

export function App() {
  const [modulo, setModulo] = useState<string>('dashboard');
  const [usuarioIdx, setUsuarioIdx] = useState(3);
  const actual = MODULOS.find((m) => m.id === modulo) ?? MODULOS[0];
  const { Componente } = actual;

  const cambiarUsuario = (idx: number) => {
    setUsuarioIdx(idx);
    setUsuario(USUARIOS[idx]!);
  };

  return (
    <div className="layout">
      <aside className="sidebar">
        <div className="brand">
          <span className="brand-logo">₿</span>
          <div>
            <strong>ERP Bancario</strong>
            <small>Cloud Native · Clean Architecture</small>
          </div>
        </div>
        <nav>
          {MODULOS.map((m) => (
            <button key={m.id} className={m.id === modulo ? 'active' : ''} onClick={() => setModulo(m.id)}>
              <span className="icon">{m.icono}</span>
              {m.nombre}
            </button>
          ))}
        </nav>
        <div className="user-box">
          <label>
            <span>Usuario / rol (RBAC)</span>
            <select value={usuarioIdx} onChange={(e) => cambiarUsuario(Number(e.target.value))}>
              {USUARIOS.map((u, i) => (
                <option key={u.actor} value={i}>
                  {u.nombre}
                </option>
              ))}
            </select>
          </label>
          <small>
            {USUARIOS[usuarioIdx]!.actor} · {USUARIOS[usuarioIdx]!.rol}
          </small>
        </div>
      </aside>
      <main className="content">
        {MODO_DEMO && (
          <div className="banner demo">
            Modo demostración: los microservicios se ejecutan dentro de su navegador con datos de ejemplo. Al recargar la página
            los datos vuelven al estado inicial. Use el selector de la barra lateral para cambiar de rol.
          </div>
        )}
        <h1>{actual.nombre}</h1>
        {/* key fuerza recarga de datos al cambiar de rol */}
        <Componente key={usuarioIdx} />
      </main>
    </div>
  );
}
