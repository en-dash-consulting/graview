import {
	NodeApiError,
	NodeConnectionTypes,
	NodeOperationError,
	type IDataObject,
	type IExecuteFunctions,
	type INodeExecutionData,
	type INodeType,
	type INodeTypeDescription,
	type JsonObject,
	type ResourceMapperValue,
} from 'n8n-workflow';
import { argumentsOf } from './shared/arguments';
import { apiPath } from './shared/host';
import { actsOf, appOf, getActArguments, getActs, getRooms, graviewRequest, searchApps } from './GenericFunctions';
import { appProperty, authenticationProperty, graviewCredentials } from './shared/properties';

export class Graview implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'Graview',
		name: 'graview',
		icon: { light: 'file:../../icons/graview.svg', dark: 'file:../../icons/graview.dark.svg' },
		group: ['transform'],
		version: 1,
		subtitle: '={{$parameter["operation"] + ": " + $parameter["resource"]}}',
		description: "Find records, run an app's acts and post messages in a Graview app",
		defaults: { name: 'Graview' },
		usableAsTool: true,
		inputs: [NodeConnectionTypes.Main],
		outputs: [NodeConnectionTypes.Main],
		credentials: graviewCredentials,
		properties: [
			authenticationProperty,
			{
				displayName: 'Resource',
				name: 'resource',
				type: 'options',
				noDataExpression: true,
				options: [
					{ name: 'Act', value: 'act' },
					{ name: 'Message', value: 'message' },
					{ name: 'Record', value: 'record' },
				],
				default: 'record',
			},
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				displayOptions: { show: { resource: ['record'] } },
				options: [{ name: 'Get Many', value: 'getAll', action: 'Get many records', description: 'Find records by kind, words and exact values' }],
				default: 'getAll',
			},
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				displayOptions: { show: { resource: ['act'] } },
				options: [{ name: 'Run', value: 'run', action: 'Run an act', description: "Run one of the app's acts, as the credential's person" }],
				default: 'run',
			},
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				displayOptions: { show: { resource: ['message'] } },
				options: [{ name: 'Post', value: 'post', action: 'Post a message', description: "Say something in one of the app's rooms, or on a record" }],
				default: 'post',
			},
			appProperty,

			// Record: Get Many
			{
				displayName: 'Kind',
				name: 'kind',
				type: 'string',
				default: '',
				placeholder: 'task',
				description: 'Only records of this kind. Empty for every kind.',
				displayOptions: { show: { resource: ['record'], operation: ['getAll'] } },
			},
			{
				displayName: 'Words',
				name: 'text',
				type: 'string',
				default: '',
				placeholder: 'van',
				description: "Words to look for, as the app's Find box reads them",
				displayOptions: { show: { resource: ['record'], operation: ['getAll'] } },
			},
			{
				displayName: 'Return All',
				name: 'returnAll',
				type: 'boolean',
				default: false,
				description: 'Whether to return all results or only up to a given limit',
				displayOptions: { show: { resource: ['record'], operation: ['getAll'] } },
			},
			{
				displayName: 'Limit',
				name: 'limit',
				type: 'number',
				typeOptions: { minValue: 1, maxValue: 200 },
				default: 50,
				description: 'Max number of results to return',
				displayOptions: { show: { resource: ['record'], operation: ['getAll'], returnAll: [false] } },
			},
			{
				displayName: 'Options',
				name: 'options',
				type: 'collection',
				placeholder: 'Add Option',
				default: {},
				displayOptions: { show: { resource: ['record'], operation: ['getAll'] } },
				options: [
					{
						displayName: 'Exact Values',
						name: 'where',
						type: 'json',
						default: '{}',
						description: 'Fields and the values they must hold, as JSON, such as {"status": "open"}',
					},
				],
			},

			// Act: Run
			{
				displayName: 'Act Name or ID',
				name: 'act',
				type: 'options',
				typeOptions: { loadOptionsMethod: 'getActs', loadOptionsDependsOn: ['app.value'] },
				default: '',
				required: true,
				description: 'The act to run. Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.',
				displayOptions: { show: { resource: ['act'], operation: ['run'] } },
			},
			{
				displayName: 'Arguments',
				name: 'arguments',
				type: 'resourceMapper',
				noDataExpression: true,
				default: { mappingMode: 'defineBelow', value: null },
				required: true,
				typeOptions: {
					loadOptionsDependsOn: ['app.value', 'act'],
					resourceMapper: {
						resourceMapperMethod: 'getActArguments',
						mode: 'add',
						fieldWords: { singular: 'argument', plural: 'arguments' },
						addAllFields: true,
						multiKeyMatch: false,
						supportAutoMap: true,
					},
				},
				displayOptions: { show: { resource: ['act'], operation: ['run'] } },
			},

			// Message: Post
			{
				displayName: 'Room Name or ID',
				name: 'room',
				type: 'options',
				typeOptions: { loadOptionsMethod: 'getRooms', loadOptionsDependsOn: ['app.value'] },
				default: '',
				required: true,
				description: 'The room to post in. Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.',
				displayOptions: { show: { resource: ['message'], operation: ['post'] } },
			},
			{
				displayName: 'Text',
				name: 'body',
				type: 'string',
				typeOptions: { rows: 3 },
				default: '',
				required: true,
				description: 'What to say',
				displayOptions: { show: { resource: ['message'], operation: ['post'] } },
			},
			{
				displayName: 'Options',
				name: 'messageOptions',
				type: 'collection',
				placeholder: 'Add Option',
				default: {},
				displayOptions: { show: { resource: ['message'], operation: ['post'] } },
				options: [
					{
						displayName: 'On Record',
						name: 'about',
						type: 'string',
						default: '',
						description: "The ID of the record whose thread to post in, for a room that is a thread on each record",
					},
					{
						displayName: 'Reply To',
						name: 'replyTo',
						type: 'string',
						default: '',
						description: 'The ID of the message this answers',
					},
				],
			},
		],
	};

	methods = {
		listSearch: { searchApps },
		loadOptions: { getActs, getRooms },
		resourceMapping: { getActArguments },
	};

	async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
		const items = this.getInputData();
		const out: INodeExecutionData[] = [];
		// One read of each app's acts per run, however many items run one.
		const acts = new Map<string, Awaited<ReturnType<typeof actsOf>>>();
		for (let index = 0; index < items.length; index += 1) {
			try {
				const resource = this.getNodeParameter('resource', index) as string;
				const app = appOf(this, index);
				if (resource === 'record') {
					const kind = (this.getNodeParameter('kind', index, '') as string).trim();
					const text = (this.getNodeParameter('text', index, '') as string).trim();
					const returnAll = this.getNodeParameter('returnAll', index, false) as boolean;
					const limit = returnAll ? Infinity : (this.getNodeParameter('limit', index, 50) as number);
					const options = this.getNodeParameter('options', index, {}) as { where?: string | IDataObject };
					const where = typeof options.where === 'string' ? (options.where.trim() === '' ? {} : (JSON.parse(options.where) as IDataObject)) : (options.where ?? {});
					let offset = 0;
					let taken = 0;
					for (;;) {
						const page = Math.min(200, limit - taken);
						const answer = await graviewRequest.call(this, 'GET', apiPath('apps', app, 'records'), 'find records', {
							qs: { ...(kind ? { kind } : {}), ...(text ? { text } : {}), ...(Object.keys(where).length > 0 ? { where: JSON.stringify(where) } : {}), limit: page, offset },
						});
						const records = (answer.records ?? []) as IDataObject[];
						for (const record of records) out.push({ json: record, pairedItem: { item: index } });
						taken += records.length;
						if (answer.next === undefined || records.length === 0 || taken >= limit) break;
						offset = Number(answer.next);
					}
				} else if (resource === 'act') {
					const name = this.getNodeParameter('act', index) as string;
					const mapped = this.getNodeParameter('arguments', index) as ResourceMapperValue;
					if (!acts.has(app)) acts.set(app, await actsOf.call(this, app));
					const schema = acts.get(app)!.find((act) => act.name === name)?.schema;
					const args = argumentsOf(mapped?.value ?? {}, schema);
					const answer = await graviewRequest.call(this, 'POST', apiPath('apps', app, 'acts', name), `run ${name}`, { body: { args } });
					out.push({ json: answer, pairedItem: { item: index } });
				} else if (resource === 'message') {
					const room = this.getNodeParameter('room', index) as string;
					const body = this.getNodeParameter('body', index) as string;
					const options = this.getNodeParameter('messageOptions', index, {}) as { about?: string; replyTo?: string };
					const args: IDataObject = { room, body, ...(options.about ? { about: options.about } : {}), ...(options.replyTo ? { replyTo: options.replyTo } : {}) };
					const answer = await graviewRequest.call(this, 'POST', apiPath('apps', app, 'acts', 'post-message'), 'post the message', { body: { args } });
					out.push({ json: answer, pairedItem: { item: index } });
				}
			} catch (error) {
				if (this.continueOnFail()) {
					out.push({ json: { error: (error as Error).message }, pairedItem: { item: index } });
					continue;
				}
				// A refusal is already said in words (NodeApiError hands itself back); anything else is said as what went wrong here.
				if (error instanceof NodeApiError) throw new NodeApiError(this.getNode(), error as unknown as JsonObject, { itemIndex: index });
				throw new NodeOperationError(this.getNode(), error as Error, { itemIndex: index });
			}
		}
		return [out];
	}
}
