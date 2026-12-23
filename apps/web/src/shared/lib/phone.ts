/** Utilitários de telefone usados no agendamento público e no painel. */

export function digitsOnly(value: string): string {
  return value.replace(/\D/g, '');
}

/** Aplica a máscara brasileira enquanto o cliente digita. */
export function formatPhone(value: string): string {
  const digits = digitsOnly(value).slice(0, 11);

  if (!digits) return '';
  if (digits.length <= 2) return `(${digits}`;
  if (digits.length <= 6) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;

  const area = digits.slice(0, 2);
  const rest = digits.slice(2);
  const firstPartLength = digits.length > 10 ? 5 : 4;

  if (rest.length <= firstPartLength) return `(${area}) ${rest}`;
  return `(${area}) ${rest.slice(0, firstPartLength)}-${rest.slice(firstPartLength)}`;
}

/** Formata números já salvos, removendo o código do país quando necessário. */
export function formatStoredPhone(value: string): string {
  let digits = digitsOnly(value);
  if (digits.length > 11 && digits.startsWith('55')) digits = digits.slice(2);
  return formatPhone(digits);
}

/** Valida DDD + 8 dígitos (fixo) ou DDD + 9 dígitos (celular). */
export function isValidPhone(value: string): boolean {
  const digits = digitsOnly(value);
  return /^[1-9]\d(?:9\d{8}|\d{8})$/.test(digits);
}

/** Número pronto para wa.me, sem duplicar o código do país. */
export function toWhatsappNumber(value: string): string {
  const digits = digitsOnly(value);
  return digits.length > 11 && digits.startsWith('55') ? digits : `55${digits}`;
}
