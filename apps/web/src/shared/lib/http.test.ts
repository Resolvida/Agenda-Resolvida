import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError, getAccessToken, http, setAccessToken } from './http';

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

afterEach(() => {
  vi.unstubAllGlobals();
  setAccessToken(null);
});

describe('http client', () => {
  it('renova o token uma única vez em 401 e repete a requisição', async () => {
    setAccessToken('old');
    const seen: string[] = [];
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      const auth = (init?.headers as Record<string, string> | undefined)?.Authorization;
      if (url.endsWith('/auth/refresh')) return json(200, { accessToken: 'new' });
      seen.push(auth ?? '');
      return auth === 'Bearer new' ? json(200, { ok: true }) : json(401, { error: { code: 'UNAUTHORIZED', message: 'x' } });
    });
    vi.stubGlobal('fetch', fetchMock);

    await expect(http.get('/me')).resolves.toEqual({ ok: true });
    expect(seen).toEqual(['Bearer old', 'Bearer new']);
    expect(fetchMock.mock.calls.filter(([u]) => String(u).endsWith('/auth/refresh'))).toHaveLength(1);
    expect(getAccessToken()).toBe('new');
  });

  it('converte erro da API em ApiError tipado', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json(409, { error: { code: 'SLOT_TAKEN', message: 'ocupado' } })));
    const error = await http.post('/public/x/booking', {}).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 409, code: 'SLOT_TAKEN' });
  });
});
