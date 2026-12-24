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
			'Set to "true" to serve the development pages under /dev, such as /dev/components, on every hostname. Off by default; never on in production.',
		schema: (value) => value === 'true'
	},
	DATABASE_APP_URL: {
		description:
			'PostgreSQL address as fm_app, used by withTenant() and readPlatform(). Required to start, not to build.',
		schema: required('DATABASE_APP_URL')
	},
	PLATFORM_DOMAIN: {
		description:
			'Stores are at <slug>.PLATFORM_DOMAIN, and platform admin at admin.PLATFORM_DOMAIN. Required to start, not to build.',
		schema: required('PLATFORM_DOMAIN')
	}
});
