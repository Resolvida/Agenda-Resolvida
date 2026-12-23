import nodemailer from 'nodemailer';
import { env } from '../../config/env.js';

export type Mail = { to: string; subject: string; html: string; text?: string };
export interface Mailer {
  send(mail: Mail): Promise<void>;
}

const consoleMailer: Mailer = {
  async send(m) {
    console.info(`[mail:console] to=${m.to} subject="${m.subject}"\n${m.text ?? m.html}`);
  },
};

function smtpMailer(): Mailer {
  const transport = nodemailer.createTransport({ host: env.SMTP_HOST, port: env.SMTP_PORT, secure: false, ignoreTLS: true });
  return { send: async (m) => void (await transport.sendMail({ from: env.MAIL_FROM, ...m })) };
}

/** Singleton substituivel em testes via setMailer. */
let current: Mailer = env.MAIL_DRIVER === 'smtp' ? smtpMailer() : consoleMailer;
export const getMailer = () => current;
export const setMailer = (m: Mailer) => {
  current = m;
};
