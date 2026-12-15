import type { Icon, ICredentialType, INodeProperties } from 'n8n-workflow';

/**
 * GRAVIEW CLOUD, SIGNED IN ONCE. n8n registers itself with Graview Cloud
 * (dynamic client registration, PKCE), and the person says which apps n8n
 * may reach and whether it may have events sent to its workflows. The
 * scopes: read and act on apps, make webhooks, and stay signed in.
 */
export class GraviewOAuth2Api implements ICredentialType {
	name = 'graviewOAuth2Api';

	extends = ['oAuth2Api'];

	displayName = 'Graview OAuth2 API';

	icon: Icon = { light: 'file:../icons/graview.svg', dark: 'file:../icons/graview.dark.svg' };

	documentationUrl = 'https://github.com/en-dash-consulting/graview/tree/main/integrations/n8n-nodes-graview#credentials';

	properties: INodeProperties[] = [
		{
			displayName: 'Use Dynamic Client Registration',
			name: 'useDynamicClientRegistration',
			type: 'hidden',
			default: true,
		},
		{
			displayName: 'Graview Cloud Address',
			name: 'serverUrl',
			type: 'string',
			default: 'https://graview.cloud',
			description: 'Where Graview Cloud signs people in. Leave it as it is unless you were given another, such as https://staging.graview.cloud.',
			required: true,
		},
		{
			displayName: 'Grant Type',
			name: 'grantType',
			type: 'hidden',
			default: 'pkce',
		},
		{
			displayName: 'Scope',
			name: 'scope',
			type: 'hidden',
			default: 'graview:read graview:write graview:hooks offline_access',
		},
		{
			displayName: 'Authentication',
			name: 'authentication',
			type: 'hidden',
			default: 'header',
		},
	];
}
