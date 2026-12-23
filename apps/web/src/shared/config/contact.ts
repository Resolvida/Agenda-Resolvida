import { brand } from './brand';

/** Contato comercial da plataforma. Valores de exemplo; configure via variáveis VITE_CONTACT_*. */
const whatsappNumber = (import.meta.env.VITE_CONTACT_WHATSAPP as string | undefined) ?? '5511999990000';

export const siteContact = {
  whatsapp: {
    number: whatsappNumber,
    display: (import.meta.env.VITE_CONTACT_WHATSAPP_DISPLAY as string | undefined) ?? '+55 11 99999-0000',
    message: `Olá! Vim pelo site da ${brand.name} e gostaria de falar sobre a agenda online.`,
  },
  email: (import.meta.env.VITE_CONTACT_EMAIL as string | undefined) ?? `contato@${brand.domain}`,
} as const;

export const whatsappUrl = `https://wa.me/${siteContact.whatsapp.number}?text=${encodeURIComponent(siteContact.whatsapp.message)}`;
