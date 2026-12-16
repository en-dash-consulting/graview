import type { IAuthenticateGeneric, Icon, ICredentialTestRequest, ICredentialType, INodeProperties } from 'n8n-workflow';

/**
 * ANY GRAVIEW HOST, BY ITS ADDRESS AND A TOKEN. For a host you run with
 * `graview serve`, the token is the key in the address it printed
 * (`graview_key=…`), sent as a bearer token, and the seat and roles say who
 * n8n acts as there. For another host, the token it issued.
 */
export class GraviewApi implements ICredentialType {
	name = 'graviewApi';

	displayName = 'Graview API';

	icon: Icon = { light: 'file:../icons/graview.svg', dark: 'file:../icons/graview.dark.svg' };

	documentationUrl = 'https://github.com/en-dash-consulting/graview/tree/main/integrations/n8n-nodes-graview#credentials';

	properties: INodeProperties[] = [
		{
			displayName: 'Host',
			name: 'host',
			type: 'string',
			default: 'http://127.0.0.1:5196',
			placeholder: 'http://127.0.0.1:5196',
			description: 'Where the Graview host answers: the address graview serve printed, without its graview_key',
			required: true,
		},
		{
			displayName: 'Token',
			name: 'token',
			type: 'string',
			typeOptions: { password: true },
			default: '',
			description: "For graview serve, the key in the address it printed (graview_key=…); set GRAVIEW_SERVE_KEY so it stays the same across runs. For another host, the token it gave you.",
			required: true,
		},
		{
			displayName: 'Act As',
			name: 'seat',
			type: 'string',
			default: '',
			placeholder: 'nora',
			description: 'On a host you run with graview serve: the id of the person n8n acts as. What they may see and do is what n8n may.',
		},
		{
			displayName: 'Roles',
			name: 'roles',
			type: 'string',
			default: '',
			placeholder: 'keeper',
			description: "On a host you run with graview serve: that person's roles in the app, separated by commas",
		},
	];

	authenticate: IAuthenticateGeneric = {
		type: 'generic',
		properties: {
			headers: {
				Authorization: '=Bearer {{$credentials.token}}',
				'x-graview-seat': '={{$credentials.seat}}',
				'x-graview-roles': '={{$credentials.roles}}',
			},
		},
	};

	test: ICredentialTestRequest = {
		request: {
			baseURL: '={{$credentials.host.replace(/\\/+$/, "")}}',
			url: '/api/apps',
			method: 'GET',
		},
	};
}
