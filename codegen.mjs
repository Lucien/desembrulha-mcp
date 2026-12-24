import { writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { tools } from './mcp.mjs';

const object = properties => ({ type: 'object', properties, required: Object.keys(properties) });
const plan = { type: 'string', enum: ['free', 'premium'] };
const price_brl = { type: 'number', enum: [0, 9.9] };
const token = { type: 'string', format: 'uuid', description: 'Private for 7 days. Privado por 7 dias.' };
const url = { type: 'string', format: 'uri' };
const status = { type: 'string', enum: ['free', 'awaiting_checkout', 'pending', 'paid', 'failed'] };
const state = { status, plan, price_brl };
const list = { type: 'array', items: {} };
const results = {
  list_templates: { templates: list },
  list_boxes: { boxes: list },
  list_songs: { songs: list },
  suggest_gift: { suggestions: list },
  preview_gift: { gift: { type: 'object' }, plan, price_brl },
  create_free_gift: { ...state, token, gift_url: url },
  create_premium_gift: { ...state, token, checkout_url: url },
  get_checkout_url: { ...state, checkout_url: url },
  get_payment_status: state,
  get_gift_link: { ...state, gift_url: url },
};
const json = schema => ({ 'application/json': { schema } });
const ref = name => ({ $ref: '#/components/schemas/' + name });
const errors = {
  400: 'Invalid request / Entrada inválida',
  404: 'Not found / Não encontrado',
  409: 'Unavailable for current status / Indisponível no estado atual',
  415: 'Expected application/json / Envie application/json',
  429: 'Rate limited / Limite de chamadas',
  '5XX': 'Service unavailable / Serviço indisponível',
};
const paths = {};
const schemas = { Error: object({ error: { type: 'string' } }) };
for (const { name, description, inputSchema } of tools) {
  const schema = name === 'preview_gift' ? {
    oneOf: [ref('create_free_gift'), ref('create_premium_gift')],
  } : inputSchema;
  schemas[name] = schema;
  const ok = { description: 'Success / Sucesso', content: json(object(results[name])) };
  const responses = name.startsWith('create_') ? { 200: ok, 201: ok } : { 200: ok };
  for (const code in errors) responses[code] = { $ref: '#/components/responses/Error' + code };
  paths['/api/v1/' + name] = {
    post: {
      operationId: name,
      description,
      requestBody: { required: true, content: json(ref(name)) },
      responses,
    },
  };
}
export const spec = {
  openapi: '3.1.0',
  info: {
    title: 'Desembrulha',
    version: '1.0.0',
    description: 'Keep creation tokens private. Human checkout only. Guarde os tokens em segredo. Apenas a pessoa pode pagar.',
  },
  servers: [{ url: 'https://desembrulha.com' }],
  paths,
  components: {
    schemas,
    responses: Object.fromEntries(Object.entries(errors).map(([code, description]) =>
      ['Error' + code, { description, content: json(ref('Error')) }])),
  },
};
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await writeFile(new URL('./openapi.json', import.meta.url), JSON.stringify(spec, null, 2) + '\n');
}
