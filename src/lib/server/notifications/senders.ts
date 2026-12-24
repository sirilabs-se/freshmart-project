// How an email leaves the app: not at all (`preview`), or over SMTP.
import nodemailer from 'nodemailer';

export type Email = {
	from: { name: string; address: string };
	to: { name: string; address: string };
	replyTo?: { name: string; address: string };
	subject: string;
	text: string;
	html: string;
};

export type EmailSender = {
	/** False for `preview`: nothing leaves, so the payload is kept. */
	sends: boolean;
	send: (email: Omit<Email, 'from'> & { fromName: string }) => Promise<void>;
};

/** A failed attempt, as a code only: providers often repeat the address in their errors. */
export class SendError extends Error {
	constructor(
		readonly code: string,
		/** The address is refused for good: do not try again. */
		readonly final = false
	) {
		super(code);
	}
}

export const sendLimitMs = 30_000;

export const previewSender: EmailSender = { sends: false, send: async () => {} };

/** Turns what nodemailer throws into a code. */
function sendError(error: unknown): SendError {
	const { responseCode, command, code } = error as {
		responseCode?: number;
		command?: string;
		code?: string;
	};
	if (responseCode) {
		// 550, 551 and 553 to "RCPT TO" say that this address cannot get mail.
		const refused = command === 'RCPT TO' && [550, 551, 553].includes(responseCode);
		return new SendError(`smtp_${responseCode}`, refused);
	}
	if (code === 'ETIMEDOUT') return new SendError('timeout');
	return new SendError('connection');
}

/** A mail server on this machine, where nothing crosses a network. */
const localHosts = ['localhost', '127.0.0.1'];

/** How nodemailer connects to the server of an `smtp://` or `smtps://` address. */
export function smtpOptions(url: string) {
	const address = new URL(url);
	// A setting in the address, such as ignoreTLS, must not turn encryption off.
	address.search = '';
	return {
		url: address.href,
		// Without this, a server that offers no encryption gets the password and the email,
		// with its secret links, in clear text.
		requireTLS: !localHosts.includes(address.hostname),
		connectionTimeout: sendLimitMs,
		greetingTimeout: sendLimitMs,
		socketTimeout: sendLimitMs,
		disableFileAccess: true,
		disableUrlAccess: true
	};
}

export function createSmtpSender(url: string, from: string): EmailSender {
	const transport = nodemailer.createTransport(smtpOptions(url));
	return {
		sends: true,
		async send({ fromName, ...email }) {
			try {
				await transport.sendMail({
					...email,
					from: { name: fromName, address: from },
					// Not the name of the software.
					xMailer: false
				});
			} catch (error) {
				throw sendError(error);
			}
		}
	};
}

export type EmailSettings =
	{ provider: 'preview' } | { provider: 'smtp'; url: string; from: string };

/** Reads the settings. Throws, naming what is missing or wrong, so that the app does not start. */
export function emailSettings(env: {
	provider?: string;
	url?: string;
	from?: string;
}): EmailSettings {
	const provider = env.provider || 'preview';
	if (provider === 'preview') return { provider };
	if (provider !== 'smtp') throw new Error('EMAIL_PROVIDER must be "preview" or "smtp".');
	if (!env.url) throw new Error('SMTP_URL is not set. It is needed with EMAIL_PROVIDER=smtp.');
	if (!env.from) throw new Error('EMAIL_FROM is not set. It is needed with EMAIL_PROVIDER=smtp.');
	if (!/^smtps?:\/\//.test(env.url))
		throw new Error('SMTP_URL must start with smtp:// or smtps://.');
	if (!/^[^\s<>,;"@]+@[^\s<>,;"@]+$/.test(env.from))
		throw new Error('EMAIL_FROM must be one plain email address.');
	return { provider, url: env.url, from: env.from };
}
