import { building } from '$app/env';
import { defineEnvVars } from '@sveltejs/kit/env';

/** A setting the app cannot run without. The build runs the app too, so it may be missing then. */
function required(name: string) {
	return (value: string | undefined): string => {
		if (value) return value;
		if (building) return '';
		throw new Error(`${name} is not set. Copy .env.example to .env.`);
	};
}

export const variables = defineEnvVars({
	DEV_PAGES: {
		description:
			'Set to "true" to serve the development pages under /dev, such as /dev/components, on PLATFORM_DOMAIN and the names below it. Off by default; never on in production.',
		schema: (value) => value === 'true'
	},
	DATABASE_APP_URL: {
		description:
			'PostgreSQL address as fm_app, used by withTenant() and readPlatform(). Required to start, not to build.',
		schema: required('DATABASE_APP_URL')
	},
	DATABASE_PLATFORM_URL: {
		description:
			'PostgreSQL address as fm_platform, used by platform admin and the notification worker. Required to start, not to build.',
		schema: required('DATABASE_PLATFORM_URL')
	},
	EMAIL_PROVIDER: {
		description:
			'"preview" (the default) sends nothing; messages show on /dev/messages. "smtp" sends them over SMTP.',
		schema: (value) => value ?? ''
	},
	SMTP_URL: {
		description: 'Needed with EMAIL_PROVIDER=smtp: smtp://user:password@host:port or smtps://…',
		schema: (value) => value ?? ''
	},
	EMAIL_FROM: {
		description: 'Needed with EMAIL_PROVIDER=smtp: the address emails come from.',
		schema: (value) => value ?? ''
	},
	SMS_PROVIDER: {
		description:
			'"preview" (the default) sends nothing; texts show on /dev/messages. "none" turns texts off. "mac" sends through Messages on this Mac, only with the development server.',
		schema: (value) => value ?? ''
	},
	SMS_TEST_RECIPIENTS: {
		description:
			'Needed with SMS_PROVIDER=mac: the only mobile numbers that get a text, separated by commas.',
		schema: (value) => value ?? ''
	},
	STORAGE_DIR: {
		description:
			'The folder for uploaded pictures, "storage" by default. It must be kept and backed up with the database.',
		schema: (value) => value || 'storage'
	},
	PLATFORM_DOMAIN: {
		description:
			'Stores are at <slug>.PLATFORM_DOMAIN, and platform admin at admin.PLATFORM_DOMAIN. Required to start, not to build.',
		schema: required('PLATFORM_DOMAIN')
	}
});
