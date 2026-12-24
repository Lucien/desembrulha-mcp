# Desembrulha MCP

[Português](README.md) · [API documentation](https://desembrulha.com/developers) · [OpenAPI](https://desembrulha.com/openapi.json) · [Open a sample gift](https://desembrulha.com/filme)

Create a digital gift with an AI assistant. The sender fulfills the promise, such as a movie night or dinner. Desembrulha delivers the card through a link.

- **Free** includes sender and recipient names, a preset message and an animated box.
- **Premium at BRL 9.90 per card** includes custom text, box design, music and a download. The payer decides whether to pay via Pix on the website.

This repository contains the MCP server, local adapter and [Skill](skills/desembrulha/SKILL.md). The private service handles card storage, payment processing and credentials. Local tools also call the hosted API.

## Try a preview without creating a card

```sh
curl -sS https://desembrulha.com/api/v1/preview_gift \
  -H 'Content-Type: application/json' \
  -d '{"to":"Bia","from":"Dani","preset":"filme"}'
```

The response includes `gift`, `plan` and `price_brl`. A preview neither stores a card nor creates a payment order.

## Connect an assistant

Look up `io.github.Lucien/desembrulha-mcp` in the [official MCP Registry](https://registry.modelcontextprotocol.io/v0.1/servers/io.github.Lucien%2Fdesembrulha-mcp/versions/latest). If your client asks for a URL, use the remote connection below.

**Remote.** Set the Streamable HTTP endpoint in your external MCP client to `https://desembrulha.com/api/mcp`. The server returns JSON. Use this request to inspect the tools without creating a card.

```sh
curl -sS https://desembrulha.com/api/mcp \
  -H 'Content-Type: application/json' \
  -H 'Accept: application/json, text/event-stream' \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list","params":{}}'
```

The site's ChatGPT integration uses `/mcp` and may require sign-in. The site owner can access it through personal plugins.

**Local.** Use Node.js 22 or later. The stdio adapter requires no external dependencies or API key. [Download the ZIP](https://desembrulha.com/desembrulha-mcp.zip) and extract it or clone the repository.

```sh
git clone https://github.com/Lucien/desembrulha-mcp.git
cd desembrulha-mcp
node --test
pwd
```

For clients supporting `mcpServers`, replace the sample path with the absolute path to `stdio.mjs` in the folder shown by `pwd`. Restart the client and ask it to list the templates to check your connection.

```json
{
  "mcpServers": {
    "desembrulha": {
      "command": "node",
      "args": ["/absolute/path/desembrulha-mcp/stdio.mjs"]
    }
  }
}
```

### Install the Skill

The [Skill on AgentSkill.sh](https://agentskill.sh/@desembrulha-com/desembrulha) guides the agent through gift suggestions and previews before it creates a link. To install it from this repository in your current project, run the [skills CLI](https://github.com/vercel-labs/skills).

```sh
npx skills add Lucien/desembrulha-mcp --skill desembrulha
```

**Manual installation.** Import [skills/desembrulha](skills/desembrulha) through your agent's skill manager or copy that folder into its skills directory. Keep [SKILL.md](https://desembrulha.com/SKILL.md) at the root of the folder. The Skill guides an agent using MCP or an authorized HTTP client.

> Preview a free movie night for Bia from Dani. Wait for my approval before creating a link.

## API and tools

Each tool accepts the same arguments over HTTP. Send `POST https://desembrulha.com/api/v1/{tool_name}` with `Content-Type: application/json` and the argument object as the request body. Responses are JSON objects. Errors use `{"error":"…"}`. The API limits request frequency. Back off after HTTP 429.

| Tool | Arguments | Result |
| --- | --- | --- |
| `list_templates` | `{}` | Free templates and messages |
| `list_boxes` | `{}` | Available boxes |
| `list_songs` | `{}` | Available tracks |
| `suggest_gift` | `occasion` up to 80 characters, optional `recipient` up to 36 | Gift idea for the occasion |
| `preview_gift` | Fields for either plan | Preview and price |
| `create_free_gift` | `to`, `from`, `preset` | Private `token` and `gift_url` |
| `create_premium_gift` | `to`, `from`, `title` and options | Private `token` and `checkout_url` |
| `get_checkout_url` | `token` | Payer's link |
| `get_payment_status` | `token` | Current status |
| `get_gift_link` | `token` | Free or paid card link |

Names must be 1–36 characters long. Free names accept letters, spaces, periods, apostrophes and hyphens. Choose a `preset` from `filme`, `sossego`, `sem-celular` or `natal`. Preset messages are in Portuguese.

Premium accepts a title of up to 70 characters. Optional fields include a message up to 280 characters, an illustration index `idea` from 0 to 6, a `track` and a `box`. Send this body to `preview_gift` to try a custom design.

```json
{
  "to": "Bia",
  "from": "Dani",
  "title": "um jantar japonês",
  "message": "Você escolhe o restaurante e eu faço a reserva.",
  "idea": 0,
  "track": "festa",
  "box": {
    "shape": "wide",
    "paper": "#20365f",
    "ribbon": "#e9af52",
    "extras": ["stars", "tag"]
  }
}
```

- `track` accepts `natal`, `romantica`, `aniversario`, `desembrulha`, `festa` or `none`.
- When supplying `box`, include all four fields. Use `cube`, `round` or `wide` and `#RRGGBB` colors. In `extras`, combine unique values from `stars`, `confetti`, `hearts`, `holly`, `tag` or `balloons`.

## Payment and privacy

Keep the creation `token` (UUID v4) secret. It expires after seven days. Released gift links remain valid after token expiry. Send the token only in request bodies to Desembrulha. Keep private links, tokens and names out of logs. Use fictional names for testing.

A `free` card is ready immediately. For Premium, `awaiting_checkout` means the payer can open checkout, enter their email and select Pix. Show the checkout link only to the payer. Wait while the status is `pending`. Once `paid`, retrieve the card with `get_gift_link`. Stop on `failed`. Avoid automatically repeating creation after a connection failure with an unknown result.

The agent neither pays nor sends messages. Share only `gift_url` with the recipient. Anyone with that link can open the card.

[MIT license](LICENSE) for files in this repository.
