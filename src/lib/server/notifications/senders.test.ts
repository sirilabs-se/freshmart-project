// Sending over SMTP, to a small server on this machine. No real provider is ever used.
import net from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import { createSmtpSender, emailSettings, SendError } from './senders.ts';

type Fake = { url: string; commands: string[]; messages: string[]; close: () => void };

/** Answers like a mail server. `recipient` is its answer to RCPT TO. */
async function fakeSmtp(recipient = '250 OK'): Promise<Fake> {
	const commands: string[] = [];
	const messages: string[] = [];
	const server = net.createServer((socket) => {
		let data: string | null = null;
		let rest = '';
		socket.setEncoding('utf8');
		socket.on('error', () => {});
		socket.write('220 fake\r\n');
		socket.on('data', (chunk: string) => {
			rest += chunk;
			let end: number;
			while ((end = rest.indexOf('\r\n')) >= 0) {
				const line = rest.slice(0, end);
				rest = rest.slice(end + 2);
				if (data !== null) {
					if (line !== '.') data += `${line}\n`;
					else {
						messages.push(data);
						data = null;
						socket.write('250 OK\r\n');
					}
					continue;
				}
				commands.push(line);
				const word = line.slice(0, 4).toUpperCase();
				if (word === 'DATA') {
					data = '';
					socket.write('354 go\r\n');
				} else if (word === 'RCPT') socket.write(`${recipient}\r\n`);
				else if (word === 'QUIT') socket.end('221 bye\r\n');
				else socket.write('250 OK\r\n');
			}
		});
	});
	await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
	const { port } = server.address() as net.AddressInfo;
	return {
		url: `smtp://127.0.0.1:${port}`,
		commands,
		messages,
		close: () => server.close()
	};
}

const email = {
	fromName: 'Åkes Livs',
	to: { name: '', address: 'kund@example.com' },
	replyTo: { name: 'Åkes Livs', address: 'kontakt@akes.example' },
	subject: 'Hej',
	text: 'Text',
	html: '<p>Html</p>'
};

let fake: Fake | undefined;
afterEach(() => fake?.close());

const failureOf = async (work: Promise<unknown>) =>
	work.then(
		() => null,
		(error: unknown) => error as SendError
	);

describe('the SMTP sender', () => {
	it('sends with the store as sender, plain text and HTML', async () => {
		fake = await fakeSmtp();
		await createSmtpSender(fake.url, 'no-reply@mail.example').send(email);
		const [message] = fake.messages;
		expect(message).toMatch(/^From: =\?UTF-8\?\S+\s*<no-reply@mail\.example>$/m);
		expect(message).toMatch(/^Reply-To: .*\s*.*<kontakt@akes\.example>$/m);
		expect(message).toMatch(/^To: kund@example\.com$/m);
		expect(message).toContain('text/plain');
		expect(message).toContain('text/html');
		expect(message).not.toMatch(/freshmart|nodemailer|X-Mailer/i);
		expect(fake.commands).toContain('RCPT TO:<kund@example.com>');
	});

	it('lets no name or subject add a header or a recipient', async () => {
		fake = await fakeSmtp();
		await createSmtpSender(fake.url, 'no-reply@mail.example').send({
			...email,
			fromName: 'Shop\r\nBcc: other@example.com',
			subject: 'Hi\r\nBcc: other@example.com'
		});
		expect(fake.messages[0]).not.toMatch(/^Bcc:/m);
		expect(fake.commands.filter((line) => line.startsWith('RCPT'))).toHaveLength(1);
	});

	it.each([
		['550 No such user kund@example.com', 'smtp_550', true],
		['451 Try later, kund@example.com', 'smtp_451', false],
		['554 Blocked', 'smtp_554', false]
	])('turns the answer %s into a code alone', async (answer, code, final) => {
		fake = await fakeSmtp(answer);
		const failure = await failureOf(
			createSmtpSender(fake.url, 'no-reply@mail.example').send(email)
		);
		expect(failure).toBeInstanceOf(SendError);
		expect(failure).toMatchObject({ code, final, message: code });
	});

	it('gives a code when there is no server', async () => {
		const failure = await failureOf(
			createSmtpSender('smtp://127.0.0.1:1', 'no-reply@mail.example').send(email)
		);
		expect(failure).toMatchObject({ code: 'connection', final: false });
	});
});

describe('emailSettings', () => {
	it('is preview unless told otherwise', () => {
		expect(emailSettings({})).toEqual({ provider: 'preview' });
		expect(emailSettings({ provider: '' })).toEqual({ provider: 'preview' });
	});

	it('refuses smtp without what it needs, naming it', () => {
		const url = 'smtp://localhost:25';
		const from = 'no-reply@mail.example';
		expect(() => emailSettings({ provider: 'smtp', from })).toThrow('SMTP_URL');
		expect(() => emailSettings({ provider: 'smtp', url })).toThrow('EMAIL_FROM');
		expect(() => emailSettings({ provider: 'smtp', url, from: 'A <a@b.se>' })).toThrow(
			'EMAIL_FROM'
		);
		expect(() => emailSettings({ provider: 'mail' })).toThrow('EMAIL_PROVIDER');
		expect(emailSettings({ provider: 'smtp', url, from })).toEqual({
			provider: 'smtp',
			url,
			from
		});
	});
});
