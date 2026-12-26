// Architecture rules from docs/architecture.md, checked by `npm run lint:architecture`.
const module = '^src/lib/server/modules/';
const moduleInside = `${module}[^/]+/.+`;
const moduleIndex = `${module}[^/]+/index\\.ts$`;
const logicTest = '\\.test\\.ts$';
const lookOnly = ['\\.svelte$', '^src/lib/ui/', '^src/lib/templates/'];

/** @type {import('dependency-cruiser').IConfiguration} */
export default {
	forbidden: [
		{
			name: 'module-only-through-index',
			comment: 'Code outside a module imports only its index.ts.',
			severity: 'error',
			from: { pathNot: `${module}[^/]+/` },
			to: { path: moduleInside, pathNot: moduleIndex }
		},
		{
			name: 'module-only-through-index-between-modules',
			comment: "A module imports another module's index.ts only.",
			severity: 'error',
			from: { path: `${module}([^/]+)/` },
			to: { path: moduleInside, pathNot: [moduleIndex, `${module}$1/`] }
		},
		{
			name: 'no-import-loops',
			comment: 'Files and modules must not import each other in a loop.',
			severity: 'error',
			from: {},
			to: { circular: true }
		},
		{
			name: 'domain-is-pure',
			comment: 'domain/ holds pure rules: nothing from server/, ui/, templates/ or .svelte files.',
			severity: 'error',
			from: { path: '^src/lib/domain/' },
			to: { path: ['^src/lib/server/', ...lookOnly] }
		},
		{
			name: 'logic-tests-ignore-the-look',
			comment: 'Logic tests must keep passing when ui/ and templates/ are replaced.',
			severity: 'error',
			from: { path: logicTest },
			to: { path: lookOnly }
		},
		{
			name: 'database-driver-only-in-db',
			comment:
				'Only src/lib/server/db/ reaches the database driver, so store data goes through withTenant(). Tests are excepted.',
			severity: 'error',
			from: { path: '^src/', pathNot: ['^src/lib/server/db/', '\\.test\\.ts$'] },
			to: { path: ['^node_modules/(@types/)?pg/', '^node_modules/drizzle-orm/node-postgres/'] }
		},
		{
			name: 'platform-pool-only-for-the-worker',
			comment:
				'The pool as fm_platform sees every store: only the notification worker and withPlatform() use it (tests excepted).',
			severity: 'error',
			from: {
				path: '^src/',
				pathNot: [
					'^src/lib/server/notifications/',
					'^src/lib/server/db/with-platform\\.ts$',
					'\\.test\\.ts$'
				]
			},
			to: { path: '^src/lib/server/db/platform-pool\\.ts$' }
		},
		{
			name: 'with-platform-only-for-the-platform-module',
			comment:
				'withPlatform() sees every store: only the module platform uses it (tests excepted).',
			severity: 'error',
			from: {
				path: '^src/',
				pathNot: [
					// tenancy and catalogue take its type alone: the next rule.
					`${module}(platform|tenancy|catalogue)/`,
					'\\.test\\.ts$'
				]
			},
			to: { path: '^src/lib/server/db/with-platform\\.ts$' }
		},
		{
			name: 'platform-transaction-only-as-a-type',
			comment:
				"tenancy and catalogue write a new store's rows in the platform's transaction: they import its type, never withPlatform().",
			severity: 'error',
			from: { path: `${module}(tenancy|catalogue)/`, pathNot: '\\.test\\.ts$' },
			to: { path: '^src/lib/server/db/with-platform\\.ts$', dependencyTypesNot: ['type-only'] }
		},
		{
			name: 'no-unresolvable-imports',
			comment: 'An import that cannot be found would hide it from the other rules.',
			severity: 'error',
			from: {},
			to: {
				couldNotResolve: true,
				pathNot: ['^\\$app/', '^\\$env/', '^\\$service-worker', '(^|/)\\$types$']
			}
		}
	],
	options: {
		doNotFollow: { path: 'node_modules' },
		exclude: { path: ['^src/lib/paraglide/', '^\\.svelte-kit/', '^build/'] },
		tsPreCompilationDeps: true,
		enhancedResolveOptions: {
			exportsFields: ['exports'],
			conditionNames: ['import', 'require', 'node', 'default', 'types'],
			extensions: ['.ts', '.js', '.svelte', '.json']
		}
	}
};
