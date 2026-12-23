/** Valida CPF (11) ou CNPJ (14) pelos digitos verificadores. */
export function validTaxId(raw: string): boolean {
  const d = raw.replace(/\D/g, '');
  if (!/^\d+$/.test(d) || /^(\d)\1+$/.test(d)) return false;
  const dv = (base: string, weights: number[]) => {
    const s = base.split('').reduce((a, c, i) => a + Number(c) * weights[i]!, 0) % 11;
    return s < 2 ? 0 : 11 - s;
  };
  if (d.length === 11) {
    const a = dv(d.slice(0, 9), [10, 9, 8, 7, 6, 5, 4, 3, 2]);
    return a === Number(d[9]) && dv(d.slice(0, 10), [11, 10, 9, 8, 7, 6, 5, 4, 3, 2]) === Number(d[10]);
  }
  if (d.length === 14) {
    const a = dv(d.slice(0, 12), [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]);
    return a === Number(d[12]) && dv(d.slice(0, 13), [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]) === Number(d[13]);
  }
  return false;
}
