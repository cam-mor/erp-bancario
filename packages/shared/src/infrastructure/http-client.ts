import { NotFoundError, UpstreamError, DomainError } from '../domain/errors';

export interface HttpJsonOptions {
  method?: string;
  body?: unknown;
  headers?: Record<string, string>;
  timeoutMs?: number;
}

/**
 * Cliente HTTP JSON para la comunicación síncrona entre microservicios.
 * Traduce las respuestas de error del servicio remoto a errores de dominio.
 */
export async function httpJson<T>(url: string, options: HttpJsonOptions = {}): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? 5000);
  let res: Response;
  try {
    res = await fetch(url, {
      method: options.method ?? 'GET',
      headers: { 'content-type': 'application/json', ...(options.headers ?? {}) },
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      signal: controller.signal,
    });
  } catch (error) {
    throw new UpstreamError(`Servicio no disponible (${url}): ${(error as Error).message}`);
  } finally {
    clearTimeout(timer);
  }

  const text = await res.text();
  const data = text ? JSON.parse(text) : undefined;
  if (res.ok) return data as T;

  const message: string = data?.error?.message ?? `Error ${res.status} en ${url}`;
  if (res.status === 404) throw new NotFoundError('Recurso remoto', url.split('/').pop() ?? url);
  if (res.status === 400 || res.status === 409 || res.status === 422) {
    throw new DomainError(message, data?.error?.code ?? 'BUSINESS_RULE');
  }
  throw new UpstreamError(message);
}
