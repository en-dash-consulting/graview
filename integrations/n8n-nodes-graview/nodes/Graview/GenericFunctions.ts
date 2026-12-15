import {
	NodeApiError,
	type IDataObject,
	type IExecuteFunctions,
	type IHookFunctions,
	type IHttpRequestMethods,
	type ILoadOptionsFunctions,
	type INodeListSearchResult,
	type INodePropertyOptions,
	type IWebhookFunctions,
	type JsonObject,
	type ResourceMapperFields,
} from 'n8n-workflow';
import { mapperFieldsOf, type HostAct } from './shared/arguments';
import { apiBaseOf, apiPath, sayRefusal, type CredentialType } from './shared/host';

type GraviewContext = IExecuteFunctions | ILoadOptionsFunctions | IHookFunctions | IWebhookFunctions;

/** Which credential the node was given: Graview Cloud's sign-in, or a token for any host. */
function credentialTypeOf(context: GraviewContext): CredentialType {
	return parameterOf(context, 'authentication', 0, 'accessToken') === 'oAuth2' ? 'graviewOAuth2Api' : 'graviewApi';
}

/**
 * A parameter, however the context asks for one: an execution by item
 * (`name, index, fallback`), a hook, a webhook or a list by the node alone
 * (`name, fallback`).
 */
function parameterOf(context: GraviewContext, name: string, index: number, fallback: unknown, options?: { extractValue: boolean }): unknown {
	if ('getInputData' in context) return (context as IExecuteFunctions).getNodeParameter(name, index, fallback, options);
	// Called on the context, whose methods read their node through `this`.
	return (context.getNodeParameter as (this: GraviewContext, name: string, fallback: unknown, options?: { extractValue: boolean }) => unknown).call(context, name, fallback, options);
}

/** A host's answer: its status and its body, whatever the status. */
export interface HostAnswer {
	readonly status: number;
	readonly body: unknown;
}

/** One request to the Graview host the credential names, its answer handed back whatever its status. */
export async function graviewAnswer(this: GraviewContext, method: IHttpRequestMethods, path: string, options: { body?: IDataObject; qs?: IDataObject } = {}): Promise<HostAnswer> {
	const type = credentialTypeOf(this);
	const credentials = await this.getCredentials(type);
	const response = (await this.helpers.httpRequestWithAuthentication.call(this, type, {
		method,
		url: `${apiBaseOf(type, credentials)}${path}`,
		...(options.body ? { body: options.body } : {}),
		...(options.qs ? { qs: options.qs } : {}),
		json: true,
		returnFullResponse: true,
		ignoreHttpStatusErrors: true,
	})) as { statusCode: number; body: unknown };
	return { status: response.statusCode, body: response.body };
}

/** One request to the host, its body handed back; a refusal thrown as an error a person can act on. */
export async function graviewRequest(this: GraviewContext, method: IHttpRequestMethods, path: string, doing: string, options: { body?: IDataObject; qs?: IDataObject } = {}): Promise<IDataObject> {
	const answer = await graviewAnswer.call(this, method, path, options);
	if (answer.status >= 200 && answer.status < 300) return (answer.body ?? {}) as IDataObject;
	const said = sayRefusal(answer.status, answer.body, doing);
	throw new NodeApiError(this.getNode(), (answer.body ?? {}) as JsonObject, { message: said.message, description: said.description, httpCode: String(answer.status) });
}

/** The app the node names, by id. */
export function appOf(context: GraviewContext, index = 0): string {
	return String(parameterOf(context, 'app', index, '', { extractValue: true }) ?? '').trim();
}

/** The acts the credential's seat may run on an app, with their arguments. */
export async function actsOf(this: GraviewContext, app: string): Promise<HostAct[]> {
	const answer = await graviewRequest.call(this, 'GET', apiPath('apps', app, 'acts'), "read the app's acts");
	return (answer.acts ?? []) as unknown as HostAct[];
}

/** The apps the credential reaches, for the app list. A host that cannot list them leaves the list empty, and the app is typed by id. */
export async function searchApps(this: ILoadOptionsFunctions, filter?: string): Promise<INodeListSearchResult> {
	const answer = await graviewAnswer.call(this, 'GET', apiPath('apps'));
	if (answer.status < 200 || answer.status >= 300) return { results: [] };
	const apps = ((answer.body as { apps?: { id: string; name?: string; url?: string }[] }).apps ?? []).filter((app) => !filter || `${app.name ?? ''} ${app.id}`.toLowerCase().includes(filter.toLowerCase()));
	return { results: apps.map((app) => ({ name: app.name ?? app.id, value: app.id, ...(app.url ? { url: app.url } : {}) })) };
}

/** The acts, as options. */
export async function getActs(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
	const app = appOf(this);
	if (!app) return [];
	return (await actsOf.call(this, app)).map((act) => ({ name: act.title ?? act.name, value: act.name, ...(act.description ? { description: act.description } : {}) }));
}

/** The rooms the seat may post in, read off `post-message`'s arguments. */
export async function getRooms(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
	const app = appOf(this);
	if (!app) return [];
	const post = (await actsOf.call(this, app)).find((act) => act.name === 'post-message');
	const room = post?.schema?.properties?.room;
	return (room?.enum ?? []).map((value) => ({ name: String(value), value: String(value) }));
}

/** The chosen act's arguments, as the resource mapper's fields. */
export async function getActArguments(this: ILoadOptionsFunctions): Promise<ResourceMapperFields> {
	const app = appOf(this);
	const name = String(this.getNodeParameter('act', '') ?? '');
	if (!app || !name) return { fields: [], emptyFieldsNotice: 'Choose an app and an act first.' };
	const act = (await actsOf.call(this, app)).find((one) => one.name === name);
	if (!act) return { fields: [], emptyFieldsNotice: `This credential may not run ${name} on this app.` };
	return { fields: mapperFieldsOf(act.schema), emptyFieldsNotice: 'This act takes no arguments.' };
}
