export const TENANT_LOGO_MAX_BYTES = 2 * 1024 * 1024;
export const TENANT_LOGO_MAX_LABEL = '2 MB';
export const TENANT_LOGO_ACCEPT = 'image/png,image/jpeg,image/webp';

const ACCEPTED_TYPES = ['image/png', 'image/jpeg', 'image/webp'];

/** Validação rápida no cliente; a API valida de novo (mime/tamanho). */
export const validateTenantLogo = (file: File): string | null => {
  if (!ACCEPTED_TYPES.includes(file.type)) return 'Formato inválido. Envie uma imagem PNG, JPG ou WebP.';
  if (file.size > TENANT_LOGO_MAX_BYTES) return `A imagem deve ter no máximo ${TENANT_LOGO_MAX_LABEL}.`;
  return null;
};
