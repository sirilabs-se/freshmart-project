<script lang="ts">
	// Every shared component in each state, to compare with the designs. Developers only:
	// the example texts are written here, because customers never see this page.
	import Button from '#lib/ui/Button.svelte';
	import Dialog from '#lib/ui/Dialog.svelte';
	import EmptyState from '#lib/ui/EmptyState.svelte';
	import Field from '#lib/ui/Field.svelte';
	import Icon from '#lib/ui/Icon.svelte';
	import IconButton from '#lib/ui/IconButton.svelte';
	import Panel from '#lib/ui/Panel.svelte';
	import { icons, type IconName } from '#lib/ui/icons.ts';
	import { getToasts } from '#lib/ui/toast.svelte.ts';

	const toasts = getToasts();
	const iconNames = Object.keys(icons) as IconName[];
	const colours = [
		'brand-50',
		'brand-100',
		'brand-200',
		'brand-600',
		'brand-700',
		'brand-800',
		'brand-900',
		'offer-100',
		'offer-400',
		'offer-800',
		'ink',
		'muted',
		'line',
		'control',
		'page',
		'tile',
		'danger',
		'white'
	];
	const long =
		'A very long text that keeps going to show how the component wraps when a translation or a product name is much longer than expected';

	let dialogOpen = $state(false);
	let longDialogOpen = $state(false);
	let leftPanelOpen = $state(false);
	let rightPanelOpen = $state(false);
	let quantity = $state(2);
</script>

<svelte:head>
	<title>Components</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<main id="main" tabindex="-1" class="shell space-y-12 py-10">
	<h1 class="text-3xl font-bold">Components</h1>

	<section class="space-y-4" aria-labelledby="colours">
		<h2 id="colours" class="text-2xl font-bold">Colours</h2>
		<ul class="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">
			{#each colours as colour (colour)}
				<li class="card overflow-hidden">
					<div class="h-16 border-b border-line" style="background: var(--color-{colour})"></div>
					<p class="p-3 text-sm font-semibold">{colour}</p>
				</li>
			{/each}
		</ul>
		<div class="flex flex-wrap gap-4">
			<div class="card p-6 shadow-card">shadow-card</div>
			<div class="card p-6 shadow-float">shadow-float</div>
		</div>
	</section>

	<section class="space-y-4" aria-labelledby="buttons">
		<h2 id="buttons" class="text-2xl font-bold">Button</h2>
		<div class="flex flex-wrap items-start gap-3">
			<Button>Primary</Button>
			<Button variant="secondary">Secondary</Button>
			<Button variant="soft">Soft</Button>
			<Button href="#buttons">A link that looks like a button</Button>
		</div>
		<div class="flex flex-wrap items-start gap-3">
			<Button disabled>Primary disabled</Button>
			<Button variant="secondary" disabled>Secondary disabled</Button>
			<Button variant="soft" disabled>Soft disabled</Button>
		</div>
		<div class="max-w-sm">
			<Button class="w-full">{long}</Button>
		</div>
	</section>

	<section class="space-y-4" aria-labelledby="icon-buttons">
		<h2 id="icon-buttons" class="text-2xl font-bold">IconButton and Icon</h2>
		<div class="flex flex-wrap gap-2">
			<IconButton icon="heart" label="Save" />
			<IconButton icon="cart" label="Cart" />
			<IconButton icon="trash" label="Remove" disabled />
		</div>
		<ul class="grid grid-cols-3 gap-3 sm:grid-cols-6 lg:grid-cols-10">
			{#each iconNames as name (name)}
				<li class="card grid justify-items-center gap-2 p-3 text-xs">
					<Icon {name} />
					{name}
				</li>
			{/each}
		</ul>
	</section>

	<section class="space-y-4" aria-labelledby="fields">
		<h2 id="fields" class="text-2xl font-bold">Field</h2>
		<form method="get" class="grid max-w-lg gap-5" novalidate>
			<Field label="Name" name="name" autocomplete="name" />
			<Field
				label="Email address"
				name="email"
				type="email"
				hint="We send the order confirmation here."
				error="Enter an email address such as name@example.com"
				value="anna@"
			/>
			<Field label="Phone number" name="phone" type="tel" disabled value="070 123 45 67" />
			<Field label="Password" name="password" type="password" autocomplete="current-password" />
			<Field
				label="New password"
				name="new-password"
				type="password"
				autocomplete="new-password"
				error="Use at least 10 characters"
			/>
			<Field label={long} name="long" hint={long} error={long} />
			<Button type="submit">Send the form</Button>
		</form>
	</section>

	<section class="space-y-4" aria-labelledby="dialogs">
		<h2 id="dialogs" class="text-2xl font-bold">Dialog and Panel</h2>
		<div class="flex flex-wrap gap-3">
			<Button variant="secondary" onclick={() => (dialogOpen = true)}>Open dialog</Button>
			<Button variant="secondary" onclick={() => (longDialogOpen = true)}>Open long dialog</Button>
			<Button variant="secondary" onclick={() => (leftPanelOpen = true)}>Open left panel</Button>
			<Button variant="secondary" onclick={() => (rightPanelOpen = true)}>Open right panel</Button>
		</div>
		<Dialog bind:open={dialogOpen} title="New list">
			<form method="dialog" class="space-y-5" novalidate>
				<Field label="List name" name="list-name" />
				<Button variant="soft" onclick={() => toasts.show('Apples added to cart')}>
					Show a message
				</Button>
				<Button type="submit" class="w-full">Create list</Button>
			</form>
		</Dialog>
		<Dialog bind:open={longDialogOpen} title={long}>
			<p>{long}. {long}.</p>
		</Dialog>
		<Panel bind:open={leftPanelOpen} side="left" title="Menu">
			<p>A panel that slides in from the left, such as the menu.</p>
		</Panel>
		<Panel bind:open={rightPanelOpen} title="Your cart">
			<EmptyState
				title="Your cart is empty"
				text="Add something fresh and it will show up here."
				href="#dialogs"
				action="Shop fresh produce"
			/>
			{#snippet footer()}
				<p>A footer that stays while the rest scrolls.</p>
			{/snippet}
		</Panel>
	</section>

	<section class="space-y-4" aria-labelledby="toasts">
		<h2 id="toasts" class="text-2xl font-bold">Toast</h2>
		<div class="flex flex-wrap gap-3">
			<Button variant="secondary" onclick={() => toasts.show('Apples added to cart')}>
				Show a message
			</Button>
			<Button variant="secondary" onclick={() => toasts.show('The code has expired', 'problem')}>
				Show a problem
			</Button>
			<Button variant="secondary" onclick={() => toasts.show(long)}>Show a long message</Button>
		</div>
	</section>

	<section class="space-y-4" aria-labelledby="empty">
		<h2 id="empty" class="text-2xl font-bold">EmptyState</h2>
		<div class="grid gap-4 md:grid-cols-2">
			<div class="card">
				<EmptyState
					title="No orders yet"
					text="Your orders will show up here."
					href="#empty"
					action="Start shopping"
				>
					{#snippet picture()}
						<div class="grid size-36 place-items-center rounded-full bg-tile text-brand-800">
							<Icon name="bag" class="size-12" />
						</div>
					{/snippet}
				</EmptyState>
			</div>
			<div class="card"><EmptyState title={long} text={long} /></div>
		</div>
	</section>

	<section class="space-y-4" aria-labelledby="classes">
		<h2 id="classes" class="text-2xl font-bold">Classes</h2>
		<div class="card max-w-lg p-6">
			<p class="font-semibold">card</p>
			<p class="text-muted">A white box with a thin border.</p>
		</div>
		<fieldset class="grid max-w-lg gap-3">
			<legend class="label">choice</legend>
			<label class="choice"><input type="radio" name="choice" checked /> Pay on delivery</label>
			<label class="choice"><input type="radio" name="choice" /> {long}</label>
			<label class="choice">
				<input type="radio" name="choice" disabled /> Card (not available)
			</label>
		</fieldset>
		<div class="max-w-40">
			<p class="label">stepper</p>
			<div class="stepper" role="group" aria-label="Quantity of apples">
				<button
					type="button"
					aria-label="Remove one apple"
					onclick={() => (quantity = Math.max(1, quantity - 1))}
				>
					<Icon name="minus" class="size-5" />
				</button>
				<span class="min-w-6 text-center font-semibold tabular-nums">{quantity}</span>
				<button type="button" aria-label="Add one more apple" onclick={() => quantity++}>
					<Icon name="plus" class="size-5" />
				</button>
			</div>
		</div>
		<p><a class="link" href="#classes">link</a>, a text link</p>
	</section>
</main>
