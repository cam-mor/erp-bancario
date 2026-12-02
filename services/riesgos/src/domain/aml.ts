import type { NivelRiesgo } from './scoring';

export interface EntradaListaRestrictiva {
  numeroDocumento: string;
  nombre: string;
  lista: string;
}

export interface ResultadoScreening {
  coincidencia: boolean;
  nivel: NivelRiesgo;
  motivo?: string;
}

/** Screening contra listas restrictivas (ONU, OFAC, PEP...). */
export function screening(
  persona: { numeroDocumento: string; nombre: string },
  lista: EntradaListaRestrictiva[],
): ResultadoScreening {
  const porDocumento = lista.find((e) => e.numeroDocumento === persona.numeroDocumento);
  if (porDocumento) {
    return { coincidencia: true, nivel: 'ALTO', motivo: `Documento reportado en lista ${porDocumento.lista}` };
  }
  const nombre = normalizar(persona.nombre);
  const porNombre = lista.find((e) => normalizar(e.nombre) === nombre);
  if (porNombre) {
    return { coincidencia: true, nivel: 'ALTO', motivo: `Nombre coincide con registro de lista ${porNombre.lista}` };
  }
  return { coincidencia: false, nivel: 'BAJO' };
}

function normalizar(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
}
