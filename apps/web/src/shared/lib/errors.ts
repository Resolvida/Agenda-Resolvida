import { isApiError } from './http';

/** Mapa único code -> mensagem amigável. Códigos desconhecidos usam a mensagem da API. */
const MESSAGES: Record<string, string> = {
  INVALID_CREDENTIALS: 'E-mail ou senha incorretos.',
  EMAIL_NOT_VERIFIED: 'Seu e-mail ainda não foi confirmado. Abra o link que enviamos (verifique também o spam).',
  RATE_LIMITED: 'Muitas tentativas em pouco tempo. Aguarde alguns minutos e tente novamente.',
  TOO_MANY_REQUESTS: 'Muitas tentativas em pouco tempo. Aguarde alguns minutos e tente novamente.',
  TOKEN_INVALID: 'O link é inválido ou expirou. Peça um novo e tente novamente.',
  TOKEN_EXPIRED: 'O link expirou. Peça um novo e tente novamente.',
  SLUG_TAKEN: 'Este endereço já está em uso. Escolha outro.',
  SLUG_RESERVED: 'Este endereço é reservado. Escolha outro.',
  TENANT_LIMIT: 'Você atingiu o limite de negócios por conta.',
  SLOT_TAKEN: 'Este horário acabou de ser preenchido por outro cliente. Escolha outro.',
  INVALID_SLOT: 'Horário indisponível. Escolha outro.',
  TOO_LATE: 'Não é mais possível alterar este agendamento (prazo mínimo de 2 horas).',
  SUBSCRIPTION_REQUIRED: 'O período de acesso terminou. Assine um plano para continuar.',
  LAST_PROFESSIONAL: 'É preciso manter ao menos um profissional ativo.',
  NO_PROFESSIONAL: 'Nenhum profissional disponível para este horário.',
  TOO_MANY_ATTEMPTS: 'Muitas tentativas em pouco tempo. Aguarde alguns minutos e tente novamente.',
  TOO_MANY_BOOKINGS: 'Você já tem agendamentos ativos demais neste negócio. Cancele algum para marcar outro.',
  INVALID_TOKEN: 'O link é inválido ou expirou. Peça um novo e tente novamente.',
  INVALID_CURRENT_PASSWORD: 'A senha atual está incorreta.',
  NO_REFRESH_TOKEN: 'Sua sessão expirou. Entre novamente.',
  INVALID_REFRESH_TOKEN: 'Sua sessão expirou. Entre novamente.',
  REFRESH_REUSED: 'Sua sessão foi encerrada por segurança. Entre novamente.',
  BAD_ORIGIN: 'Origem da requisição não permitida.',
  VALIDATION_ERROR: 'Confira os dados informados e tente novamente.',
  FILE_TOO_LARGE: 'O arquivo é grande demais.',
  UNSUPPORTED_MEDIA_TYPE: 'Formato de arquivo não suportado.',
  TENANT_NOT_FOUND: 'Negócio não encontrado.',
  APPOINTMENT_NOT_FOUND: 'Agendamento não encontrado.',
  SERVICE_NOT_FOUND: 'Serviço não encontrado.',
  PROFESSIONAL_NOT_FOUND: 'Profissional não encontrado.',
  INVALID_TRANSITION: 'Esta alteração de status não é permitida.',
  BILLING_DISABLED: 'Pagamentos indisponíveis no momento. Tente novamente mais tarde.',
  GATEWAY_ERROR: 'O provedor de pagamento não respondeu. Tente novamente.',
  ALREADY_SUBSCRIBED: 'Este negócio já possui uma assinatura ativa.',
  BILLING_UNAVAILABLE: 'Pagamentos indisponíveis no momento. Tente novamente mais tarde.',
  LAST_MASTER: 'Não é possível remover o último administrador da plataforma.',
  CANNOT_DELETE_SELF: 'Você não pode excluir a própria conta.',
  CANNOT_DELETE_MASTER: 'Remova o acesso master antes de excluir esta conta.',
  USER_NOT_FOUND: 'Nenhum usuário encontrado com este e-mail.',
  FORBIDDEN: 'Você não tem permissão para esta ação.',
  NOT_FOUND: 'Não encontrado.',
  NETWORK_ERROR: 'Sem conexão com o servidor. Verifique sua internet e tente novamente.',
};

export const errorCode = (error: unknown): string | null => (isApiError(error) ? error.code : null);

export const errorMessage = (error: unknown, fallback = 'Não foi possível concluir a operação. Tente novamente.'): string => {
  if (isApiError(error)) return MESSAGES[error.code] ?? (error.message || fallback);
  return error instanceof Error && error.message ? error.message : fallback;
};
