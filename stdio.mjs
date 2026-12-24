#!/usr/bin/env node
import { createInterface } from 'node:readline';
import { once } from 'node:events';
import { pathToFileURL } from 'node:url';
import { rpc, tools } from './mcp.mjs';

export async function invoke(name, args, send = fetch) {
  if (!tools.some(t => t.name === name)) throw new Error('Unknown tool');
  let response, body;
  try {
    response = await send('https://desembrulha.com/api/v1/' + name, {
      method: 'POST',
      redirect: 'error',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(args),
      signal: AbortSignal.timeout(15000),
    });
    body = await response.json();
  } catch {
    throw new Error('No confirmed response. Check before creating again. Confira antes de criar outro vale.');
  }
  if (!response.ok || body?.error) {
    const publicError = response.status >= 400 && response.status < 500 && typeof body?.error === 'string';
    throw new Error(publicError ? body.error : 'Service unavailable. Serviço indisponível.');
  }
  return body;
}

export async function serve(input, output, run = invoke) {
  const lines = createInterface({ input, crlfDelay: Infinity, terminal: false });
  for await (const line of lines) {
    let response;
    try {
      response = await rpc(JSON.parse(line), run);
    } catch {
      response = { jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } };
    }
    if (response !== null && !output.write(JSON.stringify(response) + '\n')) await once(output, 'drain');
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await serve(process.stdin, process.stdout);
}
