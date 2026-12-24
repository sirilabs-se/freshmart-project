import { randomBytes } from 'node:crypto';
import { hash, verify } from '@node-rs/argon2';

/** Argon2id (the library's default) with 19 MiB, 2 passes and 1 lane. */
const cost = { memoryCost: 19 * 1024, timeCost: 2, parallelism: 1 };

export const hashPassword = (password: string) => hash(password, cost);

let noAccount: Promise<string> | undefined;

/**
 * True if the password is the one behind the hash. Without a hash it checks against a hash that
 * no password matches, so that an unknown email takes as long as a wrong password.
 */
export async function passwordMatches(stored: string | null | undefined, password: string) {
	noAccount ??= hashPassword(randomBytes(32).toString('base64url'));
	const matches = await verify(stored ?? (await noAccount), password);
	return !!stored && matches;
}
