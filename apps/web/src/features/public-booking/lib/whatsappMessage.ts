import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';

export const buildWhatsappConfirmation = (p: {
  tenantName: string;
  tenantPhone: string;
  clientName: string;
  serviceName: string;
  price: number;
  date: Date;
  time?: string;
  professionalName?: string;
  isDayMode: boolean;
}): string => {
  const formattedDate = format(p.date, "EEEE, dd 'de' MMMM", { locale: ptBR });
  const proText = p.professionalName ? `\n👤 Atendente: ${p.professionalName}` : '';
  const scheduleLine = p.isDayMode
    ? `📆 Data: ${formattedDate} (dia inteiro)`
    : `📆 Data: ${formattedDate}\n⏰ Horário: ${p.time}`;

  const message = `✨ Agendamento Confirmado! ✨

Olá, ${p.clientName}!
Sua reserva foi confirmada no *${p.tenantName}*!

${scheduleLine}
💛 Serviço: ${p.serviceName} (R$ ${p.price.toFixed(2)})${proText}

Qualquer dúvida ou alteração, é só chamar aqui mesmo.
Te esperamos ${p.isDayMode ? 'no dia' : 'no horário'} marcado! 🤍`;

  const phone = p.tenantPhone.replace(/\D/g, '').replace(/^55/, '');
  return `https://wa.me/55${phone}?text=${encodeURIComponent(message)}`;
};
