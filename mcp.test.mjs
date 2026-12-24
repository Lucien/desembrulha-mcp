import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { Readable, PassThrough } from 'node:stream';
import { tools, rpc } from './mcp.mjs';
import { handleMcp } from './http.mjs';
import { invoke, serve } from './stdio.mjs';
import { spec } from './codegen.mjs';

const request = (method, params = {}) => ({ jsonrpc: '2.0', id: 0, method, params });
const call = (name, args) => request('tools/call', { name, arguments: args });
const preset = { to: 'Bia', from: 'Dani', preset: 'filme' };
const box = { shape: 'cube', extras: ['stars'], paper: '#ffffff', ribbon: '#567ABC' };
const premium = { to: 'Bia', from: 'Dani', title: 'jantar', message: '🍜', idea: 0, track: 'festa', box };
const key = 'io.modelcontextprotocol/protocolVersion';
const version = '2026-07-28';
const transport = (body, run, headers = {}, method = 'POST') =>
  handleMcp(new Request('https://desembrulha.com/mcp', {
    method,
    headers: { 'Content-Type': 'application/json', ...headers },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  }), run);

test('modern discovery, legacy initialize and incompatible version', async () => {
  const discover = (await rpc(request('server/discover'))).result;
  assert.deepEqual(discover.supportedVersions, [version]);
  assert.equal(discover.resultType, 'complete');
  assert.deepEqual(discover.capabilities.tools, {});
  for (const protocolVersion of ['2025-11-25','2025-06-18','2025-03-26','2024-11-05']) {
    const { result } = await rpc(request('initialize', { protocolVersion }));
    assert.equal(result.protocolVersion, protocolVersion);
    assert.equal(result.serverInfo.name, 'desembrulha-mcp');
  }
  assert.deepEqual((await rpc(request('ping'))).result, {});
  const unsupported = await rpc(request('tools/list', { _meta: { [key]: '2099-12-31' } }));
  assert.equal(unsupported.error.code, -32022);
});

test('tool names are unique and write annotations are explicit', async () => {
  const result = (await rpc(request('tools/list'))).result;
  assert.equal(new Set(result.tools.map(t => t.name)).size, 10);
  for (const tool of result.tools) {
    assert.equal(tool.inputSchema.type, 'object');
    assert.equal(tool.inputSchema.additionalProperties, false);
    assert.equal(tool.annotations.readOnlyHint, !tool.name.startsWith('create_'));
  }
});

test('valid calls invoke the adapter once, returning JSON and text', async () => {
  const handle = { token: crypto.randomUUID() };
  const samples = [
    ['list_templates', {}], ['list_boxes', {}], ['list_songs', {}],
    ['suggest_gift', { occasion: 'Natal' }],
    ['preview_gift', preset], ['preview_gift', premium],
    ['create_free_gift', preset], ['create_premium_gift', premium],
    ['get_payment_status', handle], ['get_checkout_url', handle], ['get_gift_link', handle],
  ];
  for (const [name, args] of samples) {
    const seen = [];
    const { result } = await rpc(call(name, args), (...a) => {
      seen.push(a);
      return { ok: true };
    });
    assert.deepEqual(seen, [[name, args]]);
    assert.deepEqual(result.structuredContent, { ok: true });
    assert.deepEqual(JSON.parse(result.content[0].text), result.structuredContent);
  }
});

test('malformed inputs, notifications and unknown tools never reach the API', async () => {
  let calls = 0;
  const run = () => { calls++; };
  const notification = call('create_free_gift', preset);
  delete notification.id;
  assert.equal(await rpc(notification, run), null);
  for (const body of [
    null, 1, 'oops', [], {}, false, [request('tools/list')], { ...notification, id: null },
    request('not_a_method'), request('tools/call', []), request('tools/call', null),
    call('constructor', {}), call('__proto__', {}), call('../other', {}), call('preview_gift', 0),
    call('preview_gift', []), call('preview_gift', null), call('preview_gift', 'abc'),
  ]) assert.ok((await rpc(body, run)).error);
  for (const [name, args] of [
    ['list_templates', { unexpected: true }],
    ['create_free_gift', { ...preset, message: 'text' }],
    ['create_free_gift', { ...preset, from: ' ' }],
    ['preview_gift', { ...premium, preset: 'natal' }],
    ['preview_gift', {}],
    ['create_premium_gift', { ...premium, track: 'invalid' }],
    ['create_premium_gift', { ...premium, message: 'a'.repeat(281) }],
    ['create_premium_gift', { ...premium, box: { ...box, extras: ['stars', 'stars'] } }],
    ['create_premium_gift', { ...premium, box: { ...box, shape: 'triangle' } }],
    ['create_premium_gift', { ...premium, box: { ...box, ribbon: '#ABC' } }],
    ['create_premium_gift', { ...premium, idea: 7 }],
    ['get_gift_link', { token: 'abc' }],
  ]) assert.equal((await rpc(call(name, args), run)).result.isError, true);
  assert.equal(calls, 0);
});

test('adapter failures do not return stack traces or UUIDs', async () => {
  const token = crypto.randomUUID();
  const { result } = await rpc(call('get_payment_status', { token }), () => {
    throw new Error('failure involving ' + token);
  });
  assert.equal(result.isError, true);
  assert.ok(!JSON.stringify(result).includes(token));
  assert.ok(!JSON.stringify(result).includes('stack'));
});

test('HTTP framing, origin checks and body limits are enforced', async () => {
  for (const method of ['GET', 'DELETE']) {
    assert.equal((await transport(undefined, null, {}, method)).status, 405);
  }
  for (const origin of ['https://elsewhere.example', 'null', 'https://desembrulha.com.example']) {
    assert.equal((await transport(request('tools/list'), null, { origin })).status, 403);
  }
  assert.equal((await transport(request('ping'), null, { 'content-type': 'text/plain' })).status, 415);
  assert.equal((await transport('💌'.repeat(2050))).status, 413);
  assert.equal((await (await transport('{')).json()).error.code, -32700);
  assert.equal((await transport({ jsonrpc: '2.0', method: 'notifications/initialized' })).status, 202);
  const response = await transport(request('tools/list'), null, { origin: 'https://www.desembrulha.com' });
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('access-control-allow-origin'), null);
  assert.match(response.headers.get('cache-control'), /no-store/);
});

test('modern HTTP validates metadata before tool execution', async () => {
  const body = call('list_templates', {});
  body.params._meta = { [key]: version, 'io.modelcontextprotocol/clientCapabilities': {} };
  const headers = { 'MCP-Protocol-Version': version, 'Mcp-Method': body.method, 'Mcp-Name': body.params.name };
  const run = () => ({ templates: [] });
  for (const name of Object.keys(headers)) {
    const response = await transport(body, run, { ...headers, [name]: 'wrong' });
    assert.equal(response.status, 400);
    assert.equal((await response.json()).error.code, -32020);
  }
  for (const name of [body.params.name, '=?base64?' + btoa(body.params.name) + '?=']) {
    const response = await transport(body, run, { ...headers, 'Mcp-Name': name });
    assert.equal((await response.json()).result.resultType, 'complete');
  }
});

test('stdio CLI returns one JSON line per request, including parse errors', () => {
  const cli = fileURLToPath(new URL('./stdio.mjs', import.meta.url));
  const input = ['{', JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }),
    JSON.stringify(request('initialize')), JSON.stringify(request('tools/list'))].join('\n') + '\n';
  const result = spawnSync(process.execPath, [cli], { input, encoding: 'utf8' });
  assert.equal(result.status, 0);
  assert.equal(result.stderr, '');
  const lines = result.stdout.trim().split('\n').map(line => JSON.parse(line));
  assert.equal(lines.length, 3);
  assert.equal(lines[0].error.code, -32700);
  assert.equal(lines[1].result.protocolVersion, '2025-11-25');
  assert.deepEqual(lines[2].result.tools, tools);
});

test('stdio uses a fixed URL, no redirects, no automatic retries, no private logging', async () => {
  let sent = [];
  const send = async (url, options) => {
    sent.push({ url, options });
    return Response.json({ error: 'internal details' }, { status: 500 });
  };
  const output = new PassThrough();
  const command = JSON.stringify(call('preview_gift', preset));
  await serve(Readable.from([command + '\n']), output, (name, args) => invoke(name, args, send));
  const result = output.read().toString();
  assert.equal(JSON.parse(result).result.isError, true);
  assert.ok(!result.includes('internal details'));
  assert.equal(sent.length, 1);
  assert.equal(sent[0].url, 'https://desembrulha.com/api/v1/preview_gift');
  assert.equal(sent[0].options.redirect, 'error');
  assert.deepEqual(JSON.parse(sent[0].options.body), preset);
});

test('OpenAPI schema matches the current tool definitions', async () => {
  const disk = JSON.parse(await readFile(new URL('./openapi.json', import.meta.url), 'utf8'));
  assert.deepEqual(disk, spec);
  for (const tool of tools) {
    assert.equal(spec.paths['/api/v1/' + tool.name].post.operationId, tool.name);
  }
});
