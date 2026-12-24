// Stateless Streamable HTTP. The caller supplies the same public-data adapter
// as the stdio transport, including any API rate limiting.
import { headerMismatch, rpc } from './mcp.mjs';

const limit = 8192;
const headers = { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' };
const error = (status, code, message, id = null) =>
  Response.json({ jsonrpc: '2.0', id, error: { code, message } }, { status, headers });

async function readBody(request) {
  if (Number(request.headers.get('content-length')) > limit) return null;
  if (!request.body) return '';
  const stream = request.body.getReader();
  const text = new TextDecoder('utf-8', { fatal: true });
  let length = 0, result = '';
  try {
    while (true) {
      const { done, value } = await stream.read();
      if (done) return result + text.decode();
      length += value.byteLength;
      if (length > limit) {
        stream.cancel().catch(() => {});
        return null;
      }
      result += text.decode(value, { stream: true });
    }
  } finally {
    stream.releaseLock();
  }
}

export async function handleMcp(request, invoke) {
  if (request.method !== 'POST')
    return new Response(null, { status: 405, headers: { ...headers, Allow: 'POST' } });
  const origin = request.headers.get('origin');
  if (origin !== null && ![
    'https://desembrulha.com', 'https://www.desembrulha.com', new URL(request.url).origin,
  ].includes(origin)) return error(403, -32600, 'Origin not allowed');
  const media = request.headers.get('content-type')?.split(';')[0].trim().toLowerCase();
  if (media !== 'application/json') return error(415, -32600, 'Use application/json');
  let message;
  try {
    const raw = await readBody(request);
    if (raw === null) return error(413, -32600, 'Request too large');
    message = JSON.parse(raw);
  } catch {
    return error(400, -32700, 'Parse error');
  }
  if (headerMismatch(message, request.headers)) {
    const id = typeof message.id === 'string' || Number.isSafeInteger(message.id) ? message.id : null;
    return error(400, -32020, 'Header mismatch', id);
  }
  const reply = await rpc(message, invoke);
  if (reply === null) return new Response(null, { status: 202, headers });
  const status = [-32022, -32600].includes(reply.error?.code) ? 400 : 200;
  return Response.json(reply, { status, headers });
}
