import {
	NodeConnectionTypes,
	type IDataObject,
	type IHookFunctions,
	type INodeType,
	type INodeTypeDescription,
	type IWebhookFunctions,
	type IWebhookResponseData,
} from 'n8n-workflow';
import { appOf, graviewAnswer, graviewRequest, searchApps } from '../Graview/GenericFunctions';
import { appProperty, authenticationProperty, graviewCredentials } from '../Graview/shared/properties';
import { admit, eventsFor, matches, signatureHolds, type DeliveryBody, type DeliveryMemory, type TriggerChoice } from '../Graview/shared/deliveries';
import { apiPath } from '../Graview/shared/host';

/** What the trigger keeps between activations: its hook, the secret shown once, and what it took. */
interface TriggerMemory extends DeliveryMemory {
	webhookId?: string;
	secret?: string;
	/** The address and events the hook was made for: another of either is another hook. */
	madeFor?: string;
}

/** The trigger's choice, as the node's fields say it. */
function choiceOf(context: IHookFunctions | IWebhookFunctions): TriggerChoice {
	const read = (name: string) => String(context.getNodeParameter(name, '') ?? '');
	const event = read('event') as TriggerChoice['event'];
	return { event, kind: read('kind'), room: read('room'), field: read('field'), value: read('value') };
}

export class GraviewTrigger implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'Graview Trigger',
		name: 'graviewTrigger',
		icon: { light: 'file:../../icons/graview.svg', dark: 'file:../../icons/graview.dark.svg' },
		group: ['trigger'],
		version: 1,
		subtitle: '={{$parameter["event"]}}',
		description: 'Starts the workflow on a new message, a record added or changed, or a field reaching a value in a Graview app',
		defaults: { name: 'Graview Trigger' },
		inputs: [],
		outputs: [NodeConnectionTypes.Main],
		credentials: graviewCredentials,
		webhooks: [{ name: 'default', httpMethod: 'POST', responseMode: 'onReceived', path: 'webhook' }],
		properties: [
			authenticationProperty,
			appProperty,
			{
				displayName: 'Trigger On',
				name: 'event',
				type: 'options',
				noDataExpression: true,
				options: [
					{ name: 'New Message', value: 'message', description: "Somebody said something in one of the app's rooms or on a record" },
					{ name: 'Record Added', value: 'recordAdded', description: 'A record was made' },
					{ name: 'Record Changed', value: 'recordChanged', description: 'A field of a record changed' },
					{ name: 'Field Reaches a Value', value: 'fieldReaches', description: "A record's field came to hold a value it did not hold before" },
				],
				default: 'message',
			},
			{
				displayName: 'Room',
				name: 'room',
				type: 'string',
				default: '',
				placeholder: 'household',
				description: 'Only messages in this room. Empty for every room.',
				displayOptions: { show: { event: ['message'] } },
			},
			{
				displayName: 'Kind',
				name: 'kind',
				type: 'string',
				default: '',
				placeholder: 'task',
				description: 'Only records of this kind. Empty for every kind.',
				displayOptions: { show: { event: ['recordAdded', 'recordChanged'] } },
			},
			{
				displayName: 'Kind',
				name: 'kind',
				type: 'string',
				default: '',
				required: true,
				placeholder: 'task',
				description: 'The kind of record whose field to watch',
				displayOptions: { show: { event: ['fieldReaches'] } },
			},
			{
				displayName: 'Field',
				name: 'field',
				type: 'string',
				default: '',
				required: true,
				placeholder: 'status',
				displayOptions: { show: { event: ['fieldReaches'] } },
			},
			{
				displayName: 'Value',
				name: 'value',
				type: 'string',
				default: '',
				placeholder: 'done',
				description: 'The value it reaches, as text: done, 42, true',
				displayOptions: { show: { event: ['fieldReaches'] } },
			},
		],
	};

	methods = { listSearch: { searchApps } };

	webhookMethods = {
		default: {
			/** Whether the hook this workflow made is still there: a 404 means it is gone, and activation makes another. */
			async checkExists(this: IHookFunctions): Promise<boolean> {
				const memory = this.getWorkflowStaticData('node') as TriggerMemory;
				if (!memory.webhookId) return false;
				const url = this.getNodeWebhookUrl('default');
				const made = `${url} ${eventsFor(choiceOf(this)).join(',')} ${appOf(this)}`;
				if (memory.madeFor !== made) return false;
				const answer = await graviewAnswer.call(this, 'GET', apiPath('hooks', memory.webhookId));
				if (answer.status === 404) {
					delete memory.webhookId;
					delete memory.secret;
					return false;
				}
				if (answer.status < 200 || answer.status >= 300) await graviewRequest.call(this, 'GET', apiPath('hooks', memory.webhookId), "check this trigger's webhook");
				return true;
			},

			/** Makes the hook on activation, keeping its id and the secret it is shown once. */
			async create(this: IHookFunctions): Promise<boolean> {
				const memory = this.getWorkflowStaticData('node') as TriggerMemory;
				const url = this.getNodeWebhookUrl('default');
				const app = appOf(this);
				const events = eventsFor(choiceOf(this));
				const hook = await graviewRequest.call(this, 'POST', apiPath('hooks'), "make this trigger's webhook", { body: { app, url, events } });
				memory.webhookId = String(hook.id);
				memory.secret = String(hook.secret);
				memory.madeFor = `${url} ${events.join(',')} ${app}`;
				memory.seen = [];
				memory.latest = {};
				return true;
			},

			/** Removes the hook on deactivation; one already gone is removed. */
			async delete(this: IHookFunctions): Promise<boolean> {
				const memory = this.getWorkflowStaticData('node') as TriggerMemory;
				if (memory.webhookId) {
					const answer = await graviewAnswer.call(this, 'DELETE', apiPath('hooks', memory.webhookId));
					if (answer.status !== 404 && (answer.status < 200 || answer.status >= 300)) await graviewRequest.call(this, 'DELETE', apiPath('hooks', memory.webhookId), "remove this trigger's webhook");
				}
				delete memory.webhookId;
				delete memory.secret;
				delete memory.madeFor;
				return true;
			},
		},
	};

	async webhook(this: IWebhookFunctions): Promise<IWebhookResponseData> {
		const memory = this.getWorkflowStaticData('node') as TriggerMemory;
		const headers = this.getHeaderData() as Record<string, string | undefined>;
		const request = this.getRequestObject() as unknown as { rawBody?: Buffer | string };
		const body = this.getBodyData() as DeliveryBody & IDataObject;
		const raw = request.rawBody ?? JSON.stringify(body);
		// Only what the host holding this hook's secret sent, made in the last five minutes.
		if (!memory.secret || !signatureHolds(memory.secret, headers['graview-signature'], raw)) {
			const response = this.getResponseObject();
			response.status(401).json({ error: 'invalid_signature' });
			return { noWebhookResponse: true };
		}
		// A test sent from the app's settings says the hook works and starts nothing.
		if (body.type === 'ping') return { webhookResponse: 'OK' };
		const taken = admit(memory, headers['graview-delivery'], body);
		if (taken !== 'new' || !matches(choiceOf(this), body)) return { webhookResponse: 'OK' };
		return { workflowData: [this.helpers.returnJsonArray([body])] };
	}
}
