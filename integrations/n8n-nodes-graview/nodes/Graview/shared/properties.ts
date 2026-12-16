import type { INodeProperties, INodeTypeDescription } from 'n8n-workflow';

/** How the node signs in: a token for any host, or Graview Cloud's sign-in. Shared with the trigger. */
export const authenticationProperty: INodeProperties = {
	displayName: 'Authentication',
	name: 'authentication',
	type: 'options',
	options: [
		{ name: 'Access Token', value: 'accessToken', description: 'Any Graview host, such as one you run with graview serve' },
		{ name: 'OAuth2', value: 'oAuth2', description: 'Graview Cloud: sign in once' },
	],
	default: 'accessToken',
};

/** The app, chosen from the list the host gives or typed by id. Shared with the trigger. */
export const appProperty: INodeProperties = {
	displayName: 'App',
	name: 'app',
	type: 'resourceLocator',
	default: { mode: 'list', value: '' },
	required: true,
	description: 'The Graview app',
	modes: [
		{
			displayName: 'From List',
			name: 'list',
			type: 'list',
			typeOptions: { searchListMethod: 'searchApps', searchable: true },
		},
		{
			displayName: 'ID',
			name: 'id',
			type: 'string',
			placeholder: 'app_x7k2…',
		},
	],
};

/** Credentials for both nodes: one shown for each way of signing in. */
export const graviewCredentials: INodeTypeDescription['credentials'] = [
	{ name: 'graviewApi', required: true, displayOptions: { show: { authentication: ['accessToken'] } } },
	{ name: 'graviewOAuth2Api', required: true, displayOptions: { show: { authentication: ['oAuth2'] } } },
];
