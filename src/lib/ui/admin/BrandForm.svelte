<script lang="ts">
	import { onMount, untrack, type Snippet } from 'svelte';
	import { storeShades, templateShades } from '#lib/domain/brand-colours.ts';
	import { settingsLimits, type BrandValues, type Problems } from '#lib/domain/store-settings.ts';
	import { m } from '#lib/paraglide/messages.js';
	import Button from '#lib/ui/Button.svelte';
	import Field from '#lib/ui/Field.svelte';
	import EditorForm from './EditorForm.svelte';
	import PictureField from './PictureField.svelte';
	import SettingsPage from './SettingsPage.svelte';
	import { problemText } from './settings-problems.ts';

	type Failed = {
		values: BrandValues;
		key: string;
		version: number;
		changed?: boolean;
		problems: Problems<BrandValues>;
		pictures: { logo?: string; favicon?: string };
	};

	type Props = {
		values: BrandValues;
		version: number;
		key: string;
		logo: string | null;
		favicon: string | null;
		failed: Failed | null;
		saved: boolean;
		/** The shop's own parts, drawn with what is typed and chosen. */
		preview: Snippet<[name: string, tagline: string, style: string, logo: string | null]>;
	};

	let { values: stored, version, key, logo, favicon, failed, saved, preview }: Props = $props();

	const original = untrack(() => JSON.stringify(stored));
	let values = $state(untrack(() => ({ ...(failed?.values ?? stored) })));
	let standard = $state(false);
	let interactive = $state(false);
	onMount(() => {
		interactive = true;
	});
	let logoDirty = $state(false);
	let chosenLogo = $state<string | null>(null);
	let removingLogo = $state(false);
	let faviconDirty = $state(false);
	const dirty = $derived(
		!!failed || standard || logoDirty || faviconDirty || JSON.stringify(values) !== original
	);

	const made = $derived(
		standard
			? { shades: {}, refused: [] }
			: storeShades(values.brandColor || null, values.accentColor || null)
	);
	// Every shade is set, so that the preview never takes one from the page around it.
	const style = $derived(
		Object.entries({ ...templateShades, ...made.shades })
			.map(([name, value]) => `--color-${name}:${value};`)
			.join('')
	);

	const pictureText: Record<string, () => string> = {
		'picture-type': m.admin_product_error_picture_type,
		'picture-broken': m.admin_product_error_picture_broken,
		'picture-animated': m.admin_product_error_picture_animated,
		'picture-too-big': m.admin_settings_picture_too_big,
		'picture-too-many-pixels': m.admin_product_error_picture_pixels
	};
	const pictureError = (field: 'logo' | 'favicon') => {
		const problem = failed?.pictures[field];
		return problem ? pictureText[problem]() : undefined;
	};

	const fieldName: Record<keyof BrandValues, () => string> = {
		name: m.admin_settings_name,
		tagline: m.admin_settings_tagline,
		brandColor: m.admin_settings_brand_colour,
		accentColor: m.admin_settings_accent_colour
	};
	const errorOf = (field: keyof BrandValues) => problemText(failed?.problems[field]);
	const faults = $derived([
		...(Object.keys(failed?.problems ?? {}) as (keyof BrandValues)[]).map((field) => ({
			field,
			text: `${fieldName[field]()}: ${errorOf(field)}`
		})),
		...(['logo', 'favicon'] as const).flatMap((field) => {
			const text = pictureError(field);
			const label = field === 'logo' ? m.admin_settings_logo() : m.admin_settings_favicon();
			return text ? [{ field, text: `${label}: ${text}` }] : [];
		})
	]);
	const colours = [
		['brandColor', 'brand', 'brand-800'],
		['accentColor', 'accent', 'offer-400']
	] as const;
</script>

<SettingsPage
	title={m.admin_settings_brand()}
	saved={saved && !failed}
	changed={!!failed?.changed}
	reload="/admin/settings/brand"
	{faults}
>
	<EditorForm {dirty} multipart>
		{#snippet children(busy)}
			<input type="hidden" name="key" value={failed?.key ?? key} />
			<input type="hidden" name="version" value={failed?.version ?? version} />
			<div class="card grid gap-4 p-4">
				<Field
					label={m.admin_settings_name()}
					name="name"
					autocomplete="off"
					error={errorOf('name')}
					bind:value={values.name}
				/>
				<Field
					label={m.admin_settings_tagline()}
					name="tagline"
					autocomplete="off"
					error={errorOf('tagline')}
					bind:value={values.tagline}
				/>
				{#each colours as [field, colour, shade] (field)}
					<div class="flex items-start gap-3">
						<Field
							class="min-w-0 grow"
							label={fieldName[field]()}
							name={field}
							autocomplete="off"
							autocapitalize="none"
							spellcheck="false"
							placeholder={templateShades[shade]}
							hint={m.admin_settings_colour_hint()}
							error={errorOf(field) ??
								(made.refused.includes(colour) ? m.admin_settings_error_colour() : undefined)}
							bind:value={values[field]}
						/>
						<input
							type="color"
							class="js-only mt-7 size-11 shrink-0 cursor-pointer"
							aria-label={m.admin_settings_pick({ field: fieldName[field]() })}
							value={/^#[0-9a-f]{6}$/i.test(values[field])
								? values[field].toLowerCase()
								: templateShades[shade]}
							oninput={(event) => (values[field] = event.currentTarget.value)}
						/>
					</div>
				{/each}
				<label class="flex min-h-11 items-center gap-3">
					<input
						type="checkbox"
						name="standardColours"
						class="size-5 shrink-0"
						bind:checked={standard}
					/>
					{m.admin_settings_standard_colours()}
				</label>
			</div>
			<noscript>
				<style>
					.js-only {
						display: none;
					}
				</style>
			</noscript>
			{@render preview(
				values.name,
				values.tagline,
				style,
				chosenLogo ?? (removingLogo ? null : logo)
			)}
			<PictureField
				name="logo"
				removeName="remove-logo"
				legend={m.admin_settings_logo()}
				hint={m.admin_settings_picture_hint()}
				maxBytes={settingsLimits.pictureBytes}
				tooBigText={m.admin_settings_picture_too_big()}
				current={logo}
				removable
				error={pictureError('logo')}
				bind:dirty={logoDirty}
				bind:chosen={chosenLogo}
				bind:removing={removingLogo}
			/>
			<PictureField
				name="favicon"
				removeName="remove-favicon"
				legend={m.admin_settings_favicon()}
				hint={m.admin_settings_picture_hint()}
				maxBytes={settingsLimits.pictureBytes}
				tooBigText={m.admin_settings_picture_too_big()}
				current={favicon}
				removable
				error={pictureError('favicon')}
				bind:dirty={faviconDirty}
			/>
			<div>
				<!-- Without JavaScript the colours are those sent back, and the button must work. -->
				<Button type="submit" disabled={busy || (interactive && made.refused.length > 0)}>
					{m.admin_product_save()}
				</Button>
			</div>
		{/snippet}
	</EditorForm>
</SettingsPage>
