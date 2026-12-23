/**
 * Agendamentos feitos neste aparelho. A API não tem busca por telefone (evita enumeração):
 * o cliente só consulta/cancela/reagenda com o manageToken recebido ao agendar, guardado aqui.
 */
const KEY = 'agenda:bookings';
const MAX_PER_SLUG = 10;

export interface StoredBooking {
  slug: string;
  token: string;
  savedAt: number;
}

const readAll = (): StoredBooking[] => {
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(parsed) ? (parsed as StoredBooking[]) : [];
  } catch {
    return [];
  }
};

const writeAll = (items: StoredBooking[]) => {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(items));
  } catch {
    // sem armazenamento: o token só vale nesta sessão da página
  }
};

export const listBookings = (slug: string): StoredBooking[] => readAll().filter((b) => b.slug === slug);

export const saveBooking = (slug: string, token: string) => {
  const others = readAll().filter((b) => b.token !== token);
  const mine = [{ slug, token, savedAt: Date.now() }, ...others.filter((b) => b.slug === slug)].slice(0, MAX_PER_SLUG);
  writeAll([...others.filter((b) => b.slug !== slug), ...mine]);
};

export const forgetBooking = (token: string) => writeAll(readAll().filter((b) => b.token !== token));
