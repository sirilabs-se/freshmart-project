import { defineEnvVars } from '@sveltejs/kit/env';

export const variables = defineEnvVars({
	DEV_PAGES: {
		description:
			'Set to "true" to serve the development pages under /dev, such as /dev/components. Off by default; never on in production.',
		schema: (value) => value === 'true'
	},
	DATABASE_APP_URL: {
		description:
			'PostgreSQL address as fm_app, used by withTenant() for shop and store admin requests. Not needed to build.',
		schema: (value) => value || undefined
	}
});
