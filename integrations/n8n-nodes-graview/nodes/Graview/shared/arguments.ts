import type { INodePropertyOptions, ResourceMapperField } from 'n8n-workflow';

/**
 * AN ACT'S ARGUMENTS, AS n8n's FIELDS: each property of the act's JSON
 * Schema as a field of the resource mapper, so the node's form follows the
 * app — and what a person filled in, read back as the act takes it.
 */

/** One property of an act's arguments, as the host describes it. */
export interface JsonSchemaProperty {
	readonly type?: string | readonly string[];
	readonly title?: string;
	readonly description?: string;
	readonly enum?: readonly unknown[];
	readonly format?: string;
	readonly anyOf?: readonly JsonSchemaProperty[];
	readonly oneOf?: readonly JsonSchemaProperty[];
	readonly items?: JsonSchemaProperty;
}

/** An act's arguments, as the host describes them. */
export interface ActSchema {
	readonly type?: string;
	readonly properties?: Readonly<Record<string, JsonSchemaProperty>>;
	readonly required?: readonly string[];
}

/** An act as the host lists it. */
export interface HostAct {
	readonly name: string;
	readonly title?: string;
	readonly description?: string;
	readonly schema?: ActSchema;
}

/** The one type a property takes, reading through `anyOf`/`oneOf` and a nullable type. */
function typeOf(property: JsonSchemaProperty): string | undefined {
	const own = Array.isArray(property.type) ? property.type.find((one) => one !== 'null') : (property.type as string | undefined);
	if (own) return own;
	for (const one of [...(property.anyOf ?? []), ...(property.oneOf ?? [])]) {
		const found = typeOf(one);
		if (found && found !== 'null') return found;
	}
	return undefined;
}

/** A property's choices, when it has a fixed set. */
function choicesOf(property: JsonSchemaProperty): readonly unknown[] | undefined {
	if (property.enum && property.enum.length > 0) return property.enum;
	for (const one of [...(property.anyOf ?? []), ...(property.oneOf ?? [])]) if (one.enum && one.enum.length > 0) return one.enum;
	return undefined;
}

/** The words a field is shown under: its title, or its name with its words parted. */
const wordsOf = (name: string, property: JsonSchemaProperty): string => {
	if (property.title) return property.title;
	const parted = name.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[-_]+/g, ' ').toLowerCase();
	return parted.charAt(0).toUpperCase() + parted.slice(1);
};

/** The resource mapper's fields for an act: every argument, required ones marked, choices as options. */
export function mapperFieldsOf(schema: ActSchema | undefined): ResourceMapperField[] {
	const required = new Set(schema?.required ?? []);
	return Object.entries(schema?.properties ?? {}).map(([id, property]) => {
		const choices = choicesOf(property);
		const type = typeOf(property);
		const field: ResourceMapperField = {
			id,
			displayName: wordsOf(id, property),
			required: required.has(id),
			defaultMatch: false,
			display: true,
			canBeUsedToMatch: false,
			type: choices
				? 'options'
				: type === 'number' || type === 'integer'
					? 'number'
					: type === 'boolean'
						? 'boolean'
						: type === 'array'
							? 'array'
							: type === 'object'
								? 'object'
								: property.format === 'date-time'
									? 'dateTime'
									: 'string',
		};
		if (choices) field.options = choices.map((choice): INodePropertyOptions => ({ name: String(choice), value: choice as string | number | boolean }));
		return field;
	});
}

/**
 * What a person filled in, read back as the act takes it: blanks left out,
 * a number typed as text made a number, a list or an object typed as JSON
 * parsed, `true`/`false` made booleans.
 */
export function argumentsOf(value: Record<string, unknown> | null | undefined, schema: ActSchema | undefined): Record<string, unknown> {
	const out: Record<string, unknown> = {};
	for (const [name, given] of Object.entries(value ?? {})) {
		if (given === null || given === undefined || given === '') continue;
		const property = schema?.properties?.[name];
		const type = property ? typeOf(property) : undefined;
		if ((type === 'number' || type === 'integer') && typeof given === 'string' && given.trim() !== '' && Number.isFinite(Number(given))) out[name] = Number(given);
		else if (type === 'boolean' && typeof given === 'string' && (given === 'true' || given === 'false')) out[name] = given === 'true';
		else if ((type === 'array' || type === 'object') && typeof given === 'string') {
			try {
				out[name] = JSON.parse(given);
			} catch {
				out[name] = given;
			}
		} else out[name] = given;
	}
	return out;
}
