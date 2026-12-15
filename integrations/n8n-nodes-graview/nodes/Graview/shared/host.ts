/**
 * WHAT A GRAVIEW HOST ANSWERS, AND WHAT A PERSON IS TOLD WHEN IT REFUSES.
 *
 * One API on every host: `graview serve` on this machine and Graview Cloud
 * answer the same paths (`/api/apps/{app}/acts`, `/records`, an act run,
 * `/api/hooks`), and every refusal is `{ error, said }`. Nothing here talks
 * to n8n, so the tests read it without a running n8n.
 */

/** Graview Cloud's address, where its people sign in and its API answers. */
export const GRAVIEW_CLOUD = 'https://graview.cloud';

/** The two credentials: a token for any host (`graview serve` among them), and Graview Cloud's sign-in. */
export type CredentialType = 'graviewApi' | 'graviewOAuth2Api';

/** Where a credential's host answers its API: the address it names, with no trailing slash. Graview Cloud's MCP address is read as Cloud itself. */
export function apiBaseOf(type: CredentialType, credentials: Record<string, unknown>): string {
	const said = String((type === 'graviewApi' ? credentials.host : credentials.serverUrl) ?? '').trim();
	if (said === '') return GRAVIEW_CLOUD;
	let url: URL;
	try {
		url = new URL(said);
	} catch {
		return said.replace(/\/+$/, '');
	}
	if (type === 'graviewOAuth2Api') {
		// The protected resource (https://mcp.graview.cloud/mcp) names the issuer, whose host the API is on.
		const host = url.host.replace(/^mcp\./, '');
		return `${url.protocol}//${host}`;
	}
	return `${url.origin}${url.pathname.replace(/\/+$/, '')}`;
}

/** A path under the API, its parts encoded. */
export const apiPath = (...parts: readonly string[]): string => `/api/${parts.map((part) => encodeURIComponent(part)).join('/')}`;

/** What a refusal says to the person in n8n: a line, and what to do about it. */
export interface Said {
	readonly message: string;
	readonly description: string;
}

/** A refusal from the host, in words a person can act on. `doing` is what was being done ("make this trigger's webhook"). */
export function sayRefusal(status: number, body: unknown, doing: string): Said {
	const answer = (body && typeof body === 'object' ? body : {}) as { error?: unknown; said?: unknown };
	const code = typeof answer.error === 'string' ? answer.error : '';
	const hostSaid = typeof answer.said === 'string' && answer.said !== '' ? answer.said : `Graview answered ${status}.`;
	if (status === 401) {
		return {
			message: `Graview did not accept the credential, so n8n could not ${doing}`,
			description:
				'For a host you run with graview serve, the token is the key in the address it printed (graview_key=…), and each run mints a new one unless GRAVIEW_SERVE_KEY is set. For Graview Cloud, reconnect the credential.',
		};
	}
	if (code === 'insufficient_scope') {
		return {
			message: 'This Graview connection may not make webhooks',
			description:
				'Reconnect the Graview credential and leave the box that lets n8n have messages sent to it ticked on the consent page. Then activate the workflow again.',
		};
	}
	if (code === 'not_owner') {
		return { message: "Only the app's owner can make a webhook on it", description: `${hostSaid} Connect as the person who owns the app or workspace.` };
	}
	if (code === 'too_many_here') {
		return {
			message: 'This app already has as many webhooks as Graview allows one person on it (10)',
			description:
				"Each active Graview Trigger on an app holds one. Turn off another workflow that listens to this app, or remove a webhook in the app's settings under Webhook, and activate this one again.",
		};
	}
	if (code === 'too_many') {
		return {
			message: 'Your account has as many webhooks made by connected apps as Graview allows (50)',
			description: "Turn off workflows you no longer use, or remove webhooks in your apps' settings under Webhook, and activate this one again.",
		};
	}
	if (code === 'slow_down') {
		return { message: 'Graview asked n8n to slow down', description: `${hostSaid} Try again in a few minutes.` };
	}
	if (code === 'invalid_url') {
		return {
			message: "Graview cannot send events to this n8n's webhook address",
			description: `${hostSaid} Graview Cloud posts only to a public https address on port 443: set n8n's WEBHOOK_URL to its public https address. A host you run with graview serve posts to any address this machine reaches.`,
		};
	}
	if (code === 'invalid_events') {
		return {
			message: 'This Graview host does not send that event',
			description: `${hostSaid} Choose another event, or use a host that sends it.`,
		};
	}
	if (code === 'not_found' || status === 404) {
		return {
			message: `Graview found nothing to ${doing} there`,
			description: `${hostSaid} Check the app, and that the credential reaches it.`,
		};
	}
	if (code === 'not_in_plan') {
		return { message: "This workspace's plan does not allow webhooks", description: hostSaid };
	}
	return { message: `Graview refused to ${doing}`, description: hostSaid };
}
