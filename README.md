# Desembrulha MCP

[English](README.en.md) · [Documentação da API](https://desembrulha.com/developers) · [OpenAPI](https://desembrulha.com/openapi.json) · [Abrir uma surpresa](https://desembrulha.com/filme)

Crie vales-presente pelo seu assistente de IA. Quem oferece o vale realiza a promessa. O Desembrulha entrega o cartão digital por link.

- **Grátis** inclui nomes de quem dá e recebe, mensagem pronta e caixa animada.
- **Premium por R$ 9,90** inclui texto livre, caixa personalizada, trilha e download. A pessoa decide se paga via Pix no site.

Este repositório contém o servidor MCP, o adaptador local e a [Skill](skills/desembrulha/SKILL.md). O armazenamento de cartões, o processamento de pagamentos e as credenciais ficam no serviço privado. Mesmo em execução local, as chamadas às ferramentas usam a API hospedada.

## Experimente sem criar um cartão

```sh
curl -sS https://desembrulha.com/api/v1/preview_gift \
  -H 'Content-Type: application/json' \
  -d '{"to":"Bia","from":"Dani","preset":"filme"}'
```

A resposta traz `gift`, `plan` e `price_brl`. A prévia não salva o cartão nem abre um pedido de pagamento.

## Conecte um assistente

No [registro oficial do MCP](https://registry.modelcontextprotocol.io/v0.1/servers/io.github.Lucien%2Fdesembrulha-mcp/versions/latest), procure por `io.github.Lucien/desembrulha-mcp`. Se o cliente pedir uma URL, use a conexão remota abaixo.

**Remoto.** Em clientes externos com transporte Streamable HTTP, informe `https://desembrulha.com/api/mcp`. O servidor responde em JSON. Para conferir as ferramentas sem criar um cartão, use a chamada abaixo.

```sh
curl -sS https://desembrulha.com/api/mcp \
  -H 'Content-Type: application/json' \
  -H 'Accept: application/json, text/event-stream' \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list","params":{}}'
```

A integração do site com o ChatGPT usa `/mcp` e pode exigir login. O proprietário pode acessar essa integração pelos plugins pessoais.

**Local.** Use Node.js 22 ou mais recente. O adaptador stdio dispensa dependências externas e chave de API. [Baixe o ZIP](https://desembrulha.com/desembrulha-mcp.zip) e extraia os arquivos ou clone o repositório.

```sh
git clone https://github.com/Lucien/desembrulha-mcp.git
cd desembrulha-mcp
node --test
pwd
```

Em clientes que aceitam `mcpServers`, substitua o caminho abaixo pelo caminho absoluto de `stdio.mjs` na pasta exibida por `pwd`. Reinicie o cliente e peça a lista de modelos para verificar a conexão.

```json
{
  "mcpServers": {
    "desembrulha": {
      "command": "node",
      "args": ["/caminho/absoluto/desembrulha-mcp/stdio.mjs"]
    }
  }
}
```

### Instale a Skill

A [Skill no AgentSkill.sh](https://agentskill.sh/@desembrulha-com/desembrulha) orienta o agente a sugerir e conferir o vale antes de criar um link. Para instalar a partir deste repositório no projeto atual, use o [CLI skills](https://github.com/vercel-labs/skills).

```sh
npx skills add Lucien/desembrulha-mcp --skill desembrulha
```

**Instalação manual.** Importe a pasta [skills/desembrulha](skills/desembrulha) pelo gerenciador de Skills do seu agente ou copie a pasta inteira para o diretório de Skills que ele usa. Mantenha o arquivo [SKILL.md](https://desembrulha.com/SKILL.md) na raiz da pasta. A Skill orienta o uso do MCP ou de um cliente HTTP autorizado.

> Mostre uma prévia grátis de uma noite de cinema para a Bia, de Dani. Espere eu aprovar antes de criar o link.

## API e ferramentas

Cada ferramenta aceita os mesmos argumentos na API. Envie `POST https://desembrulha.com/api/v1/{tool_name}` com `Content-Type: application/json` e o objeto de argumentos no corpo. A resposta é um objeto JSON. Erros trazem `{"error":"…"}`. A API limita a frequência das chamadas. Aguarde antes de tentar novamente em caso de HTTP 429.

| Ferramenta | Argumentos | Resultado |
| --- | --- | --- |
| `list_templates` | `{}` | Modelos e mensagens gratuitas |
| `list_boxes` | `{}` | Caixas disponíveis |
| `list_songs` | `{}` | Trilhas disponíveis |
| `suggest_gift` | `occasion` até 80 caracteres, `recipient` opcional até 36 | Sugestão para a ocasião |
| `preview_gift` | Campos do plano escolhido | Prévia e preço |
| `create_free_gift` | `to`, `from`, `preset` | `token` privado e `gift_url` |
| `create_premium_gift` | `to`, `from`, `title` e opções | `token` privado e `checkout_url` |
| `get_checkout_url` | `token` | Link do pagador |
| `get_payment_status` | `token` | Estado atual |
| `get_gift_link` | `token` | Link do cartão grátis ou pago |

Os nomes devem ter de 1 a 36 caracteres. No grátis, use letras, espaços, pontos, apóstrofos ou hífens. Escolha um `preset` entre `filme`, `sossego`, `sem-celular` e `natal`.

No Premium, o título comporta até 70 caracteres. São opcionais a mensagem de até 280 caracteres, a ilustração `idea` de 0 a 6, a trilha `track` e a caixa `box`. Para testar uma combinação, envie este corpo a `preview_gift`.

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

- `track` aceita `natal`, `romantica`, `aniversario`, `desembrulha`, `festa` ou `none`.
- Se informar `box`, inclua os quatro campos. Use `cube`, `round` ou `wide` e cores `#RRGGBB`. Em `extras`, combine sem repetição `stars`, `confetti`, `hearts`, `holly`, `tag` ou `balloons`.

## Pagamento e privacidade

Guarde o `token` de criação (UUID v4) como segredo. Ele expira em sete dias. A expiração preserva os links dos cartões já liberados. Envie-o apenas no corpo das consultas ao Desembrulha. Evite registrar tokens, links privados ou nomes em logs. Use dados fictícios em testes.

No grátis, o estado `free` libera o cartão imediatamente. No Premium, `awaiting_checkout` indica que a pessoa deve abrir o checkout, informar o e-mail e escolher o Pix. Entregue esse link apenas ao pagador. Aguarde em `pending`. Em `paid`, recupere o cartão com `get_gift_link`. Se receber `failed`, interrompa o fluxo. Após uma falha de conexão com resultado incerto, evite repetir a criação automaticamente.

O agente não paga nem envia mensagens. Compartilhe apenas o `gift_url` com quem vai receber a surpresa. Qualquer pessoa com esse link pode abrir o cartão.

[Licença MIT](LICENSE) para os arquivos deste repositório.
