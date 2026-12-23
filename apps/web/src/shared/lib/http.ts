/**
 * Cliente HTTP único da aplicação.
 * - baseURL: VITE_API_URL + /api/v1 (sem VITE_API_URL usa o proxy do Vite em /api/v1)
 * - access token só em memória; refresh opaco vai por cookie httpOnly (credentials: 'include')
 * - 401 => POST /auth/refresh uma vez (deduplicado) e repete a requisição
 * - erros tipados: ApiError { status, code, message, details }
 */
export interface ApiErrorBody {
  error: { code: string; message: string; details?: unknown };
}

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export const isApiError = (value: unknown): value is ApiError => value instanceof ApiError;

// Aceita VITE_API_URL com ou sem o sufixo /api/v1 (sem a variável, usa o proxy do Vite).
const API_ORIGIN = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/+$/, '').replace(/\/api\/v1$/, '') ?? '';
export const API_BASE_URL = `${API_ORIGIN}/api/v1`;

/** Converte uma URL devolvida pela API (ex.: /uploads/x.png) em URL absoluta. */
export const assetUrl = (url: string | null | undefined): string | null => {
  if (!url) return null;
  return /^https?:\/\//i.test(url) ? url : `${API_ORIGIN}${url}`;
};

let accessToken: string | null = null;
let sessionLostHandler: (() => void) | null = null;

export const setAccessToken = (token: string | null) => {
  accessToken = token;
};
export const getAccessToken = () => accessToken;
/** Chamado quando o refresh falha (sessão perdida). */
export const onSessionLost = (handler: () => void) => {
  sessionLostHandler = handler;
};

/** Roteador do modo demonstrativo: intercepta rotas de tenants fictícios sem tocar a API. */
export interface DemoRouter {
  match: (path: string) => boolean;
  handle: (req: { method: string; path: string; query?: Query; body?: unknown }) => Promise<unknown>;
}
let demoRouter: DemoRouter | null = null;
export const registerDemoRouter = (router: DemoRouter) => {
  demoRouter = router;
};

type Query = Record<string, string | number | boolean | undefined | null>;

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  query?: Query;
  body?: unknown;
  /** Envia o access token (padrão true). */
  auth?: boolean;
  signal?: AbortSignal;
}

const buildUrl = (path: string, query?: Query) => {
  const params = new URLSearchParams();
  Object.entries(query ?? {}).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') params.set(key, String(value));
  });
  const qs = params.toString();
  return `${API_BASE_URL}${path}${qs ? `?${qs}` : ''}`;
};

let refreshing: Promise<string | null> | null = null;

/** Troca o cookie de refresh por um novo access token. Deduplicado. */
export const refreshAccessToken = (): Promise<string | null> => {
  refreshing ??= (async () => {
    try {
      const res = await fetch(buildUrl('/auth/refresh'), { method: 'POST', credentials: 'include' });
      if (!res.ok) throw new Error('refresh_failed');
      const data = (await res.json()) as { accessToken: string };
      accessToken = data.accessToken;
      return accessToken;
    } catch {
      accessToken = null;
      return null;
    } finally {
      refreshing = null;
    }
  })();
  return refreshing;
};

const parseError = async (res: Response): Promise<ApiError> => {
  try {
    const body = (await res.json()) as Partial<ApiErrorBody>;
    if (body.error) return new ApiError(res.status, body.error.code, body.error.message, body.error.details);
  } catch {
    // corpo não JSON
  }
  return new ApiError(res.status, 'UNKNOWN', 'Não foi possível concluir a operação. Tente novamente.');
};

const send = (path: string, opts: RequestOptions): Promise<Response> => {
  const isForm = typeof FormData !== 'undefined' && opts.body instanceof FormData;
  const headers: Record<string, string> = {};
  if (opts.body !== undefined && !isForm) headers['Content-Type'] = 'application/json';
  if (opts.auth !== false && accessToken) headers.Authorization = `Bearer ${accessToken}`;
  return fetch(buildUrl(path, opts.query), {
    method: opts.method ?? 'GET',
    headers,
    credentials: 'include',
    signal: opts.signal,
    body: opts.body === undefined ? undefined : isForm ? (opts.body as FormData) : JSON.stringify(opts.body),
  });
};

export async function request<T>(path: string, opts: RequestOptions = {}): Promise<T> {
  if (demoRouter?.match(path)) {
    return (await demoRouter.handle({ method: opts.method ?? 'GET', path, query: opts.query, body: opts.body })) as T;
  }

  let res: Response;
  try {
    res = await send(path, opts);
  } catch {
    throw new ApiError(0, 'NETWORK_ERROR', 'Sem conexão com o servidor. Verifique sua internet e tente novamente.');
  }

  if (res.status === 401 && opts.auth !== false && !path.startsWith('/auth/')) {
    const token = await refreshAccessToken();
    if (!token) {
      sessionLostHandler?.();
      throw await parseError(res);
    }
    res = await send(path, opts);
  }

  if (!res.ok) throw await parseError(res);
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

export const http = {
  get: <T>(path: string, query?: Query, signal?: AbortSignal) => request<T>(path, { query, signal }),
  post: <T>(path: string, body?: unknown, opts?: Pick<RequestOptions, 'auth' | 'query'>) =>
    request<T>(path, { method: 'POST', body: body ?? {}, ...opts }),
  put: <T>(path: string, body?: unknown) => request<T>(path, { method: 'PUT', body: body ?? {} }),
  patch: <T>(path: string, body?: unknown) => request<T>(path, { method: 'PATCH', body: body ?? {} }),
  delete: <T>(path: string) => request<T>(path, { method: 'DELETE' }),
  upload: <T>(path: string, form: FormData) => request<T>(path, { method: 'POST', body: form }),
};
