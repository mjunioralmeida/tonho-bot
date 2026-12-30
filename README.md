<p align="center"><img src="docs/capa.svg" alt="Tonho, o bot do grupo que só fala quando é chamado" width="100%"></p>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/licen%C3%A7a-GPL--3.0-12372a" alt="Licença GPL-3.0"></a>
  <img src="https://img.shields.io/badge/node-%E2%89%A5%2022.12-12372a" alt="Node.js 22.12 ou mais novo">
  <img src="https://img.shields.io/badge/sistema-Linux-12372a" alt="Linux">
</p>

# Tonho

Bot de WhatsApp para **um** grupo de amigos: conversa quando é chamado, faz
figurinha, transcreve áudio e desenha o que pedirem. Dá para usar
[sem pagar nada](#de-graça-com-groq-e-cloudflare).

- **Fica quieto:** só responde quando é chamado: @, nome na frase, resposta a ele ou comando.
- **Custo controlado:** limite de respostas por hora e teto de tokens por resposta.
- **Do seu jeito:** a personalidade fica em um arquivo de texto.
- **Se vira sozinho:** reconecta quando a internet cai.

> [!WARNING]
> **Use somente um número secundário e descartável.** O bot entra por QR Code no
> WhatsApp Web, uma automação não oficial, e o número **pode ser banido**. Nunca
> use seu número principal nem o número de uma empresa.

**Neste README:** [Requisitos](#requisitos) · [Instalação](#instalação) ·
[Comandos](#comandos) · [Configuração](#configuração-env) · [Custo](#custo) ·
[Operação](#operação) · [Privacidade](#privacidade) · [Código](#código) ·
[Créditos e licença](#créditos-e-licença)

## Requisitos

- Linux com systemd
- Node.js 22.12 ou mais novo
- ffmpeg do sistema: `sudo apt install ffmpeg`
- Uma chave de API compatível com OpenAI, para conversar e transcrever:
  - [Groq](https://console.groq.com): tem plano grátis;
  - [OpenAI](https://platform.openai.com): paga. A assinatura do ChatGPT não serve,
    a API é cobrada à parte.
- Opcional, para o `/imagina`: uma conta na [Cloudflare](https://dash.cloudflare.com),
  que tem cota diária grátis.

## Instalação

Baixe ou clone este repositório e, dentro da pasta:

```bash
sudo apt install ffmpeg
npm install              # baixa também o Chrome que o bot usa
./tonho.sh chave         # cria o .env, salva sua chave e liga o bot
./tonho.sh qr            # escaneie com o número secundário
```

No celular do número secundário: **Aparelhos conectados > Conectar um aparelho**.
Depois, coloque o número no grupo e mande lá a mensagem `/ativar CODIGO`. O
código aparece em `./tonho.sh logs`. Para mudar de grupo, mande a mesma mensagem
no grupo novo.

### De graça, com Groq e Cloudflare

O padrão do `.env` é a OpenAI. Para usar a Groq, copie o `.env.example` para `.env` e
troque estas linhas **antes** de rodar `./tonho.sh chave`:

```ini
OPENAI_API_BASE=https://api.groq.com/openai/v1
MODEL=qwen/qwen3.8-27b
FALLBACK_MODEL=openai/gpt-oss-120b
REASONING_EFFORT=none
FALLBACK_REASONING_EFFORT=low
FALLBACK_MAX_TOKENS=800
TRANSCRICAO_MODEL=whisper-large-v3-turbo
PESQUISA_MODEL=openai/gpt-oss-20b
PESQUISA_FALLBACK_MODEL=openai/gpt-oss-120b
```

Para o `/imagina`, no painel da Cloudflare abra **Workers AI > REST API**, crie o token
e rode `./tonho.sh imagem`, que pede o Account ID e o token.

Em 29/12/2026, as cotas grátis eram de 100 respostas por dia em cada um dos dois
modelos da Groq e cerca de 95 imagens por dia na Cloudflare. Quando a cota acaba, o bot
reage com ❌ até liberar.

## Comandos

| No grupo | O que faz |
| --- | --- |
| `@Tonho ...` | Conversa. Se for resposta a uma mensagem, ele lê a mensagem citada. |
| `/fig` | Imagem vira figurinha: na legenda ou em resposta. Vídeo e GIF viram figurinha animada (até 6 s). |
| `/img` | Em resposta a uma figurinha, devolve a imagem. Se for animada, só o primeiro quadro. |
| `/escreva` | Em resposta a um áudio ou vídeo, transcreve. |
| `/imagina ...` | Desenha o que for pedido. Recusa pessoas reais, nudez e violência. |
| `/pesquisar ...` | Procura na internet e responde com as fontes. Também vale pedir: `Tonho, pesquisa ...`. Só na Groq. |
| `/esquecer` | Apaga o que o bot aprendeu sozinho sobre quem mandou. |
| `/reseta` | Apaga o contexto da conversa. |

Também valem como chamado, sem precisar do @: escrever o nome em qualquer parte da frase
(`Tonho, ...`) e responder a uma mensagem de texto dele.

Ele ignora todo o resto: conversa normal, resposta a uma figurinha
dele, conversa privada e outros grupos.

## Configuração (.env)

| Variável | Padrão | Para que serve |
| --- | --- | --- |
| `OPENAI_API_KEY` | vazio | Sua chave. Sem ela, só `/fig`, `/img` e `/reseta` funcionam. |
| `OPENAI_API_BASE` | OpenAI | Endereço de qualquer API compatível. |
| `MODEL` / `FALLBACK_MODEL` | `gpt-6-luna` / `gpt-5.6-luna` | Modelo principal e reserva. |
| `REASONING_EFFORT` | `none` | Deixe vazio se o provedor recusar o parâmetro. |
| `FALLBACK_REASONING_EFFORT` / `FALLBACK_MAX_TOKENS` | iguais aos do principal | Esforço e teto de tokens só do modelo reserva. |
| `TOKENS_PARAM` | `max_completion_tokens` | Alguns provedores usam `max_tokens`. |
| `TRANSCRICAO_*` | OpenAI, `gpt-transcribe` | Base, chave e modelo só para `/escreva`. |
| `CLOUDFLARE_*` | vazio | Conta e token do `/imagina`. Salve com `./tonho.sh imagem`. |
| `IMAGEM_MODEL` / `IMAGENS_POR_HORA` | FLUX.2 klein 4B / 10 | Modelo e limite de imagens por hora. |
| `PESQUISA_MODEL` / `PESQUISA_FALLBACK_MODEL` | vazio | Modelos da Groq com `browser_search`, para o `/pesquisar`. |
| `PESQUISAS_POR_HORA` | 10 | Limite de pesquisas por hora. |
| `CONVERSA_CLOUDFLARE_MODEL` | vazio | Modelo da Cloudflare para a conversa, antes do `MODEL`. Divide a cota com o `/imagina`. |
| `APRENDER_MODEL` / `APRENDER_A_CADA` | vazio / 8 | Modelo que escolhe o que lembrar e a cada quantas falas. Vazio = não aprende. |
| `LIMITE_POR_HORA` | 30 | Respostas em qualquer janela de 60 minutos. |
| `LIMITE_POR_PESSOA` | 15 | Quantas dessas respostas uma mesma pessoa pode usar. |
| `MAX_TOKENS` | 300 | Teto de tokens por resposta. |
| `MAX_HISTORICO` | 20 | Mensagens de contexto guardadas. |
| `MAX_AUDIO_SEGUNDOS` | 300 | Duração máxima de um áudio. |
| `MAX_AUDIO_MINUTOS_POR_HORA` | 15 | Soma de áudio transcrito por hora. |
| `BOT_NAME`, `PREFIX`, `TIMEZONE` | Tonho, `/`, São Paulo | Nome, prefixo dos comandos e fuso. |
| `GRUPO_ID` | vazio | Fixa o grupo pelo ID, sem usar `/ativar`. |

O tom das respostas, inclusive das pesquisas, fica em `persona.txt` e vale na mensagem seguinte, sem
reiniciar. Para ele lembrar de coisas da turma, crie um `memoria.md` com um fato por linha
(até 3.000 caracteres). Também vale na hora, fica fora do Git e só quem cuida do bot escreve nele:
nada do grupo é gravado lá. Com `APRENDER_MODEL`, ele também aprende sozinho fatos leves que cada um
contar de si, em `dados/aprendido.md`, que dá para ler e editar. Mudanças no `.env` exigem `./tonho.sh start` de novo.

## Custo

- Comandos e tentativas que falham também contam no limite por hora. Ao estourar,
  o bot avisa uma vez e fica quieto. A contagem sobrevive a reinícios.
- Preços da OpenAI em 27/12/2026: `gpt-6-luna` custa US$ 0,10 por milhão de tokens
  de entrada e US$ 0,50 de saída; `gpt-transcribe`, US$ 0,0045 por minuto.
- Estimativa: uma resposta comum sai por menos de US$ 0,001. O teto de áudio
  equivale a cerca de US$ 0,07 por hora.
- Defina também um limite de gasto no painel do provedor.

## Operação

```bash
./tonho.sh start      # liga (e religa, se já estiver ligado)
./tonho.sh stop       # desliga
./tonho.sh status
./tonho.sh logs       # Ctrl+C sai sem desligar
./tonho.sh qr         # mostra o QR quando for preciso escanear
./tonho.sh chave      # salva a chave de IA no .env e religa o bot
./tonho.sh imagem     # salva a conta e o token da Cloudflare para o /imagina
./tonho.sh remover    # tira o serviço do systemd
```

O bot liga sozinho quando você entra na sua conta do Linux e para quando você
sai. Para mantê-lo ligado mesmo sem login: `sudo loginctl enable-linger $USER`.

Quando a conexão cai, ele tenta de novo sozinho, esperando de 5 segundos a 5
minutos. Se o WhatsApp desvincular o aparelho, o log mostra
`PRECISA ESCANEAR O QR`: rode `./tonho.sh qr`.

**Não responde quando marcam?** Veja `./tonho.sh logs`. "Menção ignorada" quer
dizer que o @ não foi reconhecido como sendo dele; digitar `@Tonho` à mão funciona.

## Privacidade

- Vão para a API: o que disserem ao bot, a mensagem citada, o nome de exibição de
  quem falou e os áudios do `/escreva`. O resto da conversa do grupo não é enviado,
  e números de telefone em menções são removidos. Avise o pessoal.
- No `/imagina`, o pedido vai para a API de conversa e a descrição, para a Cloudflare.
- No `/pesquisar`, o pedido e a mensagem citada vão para a Groq, que busca pelo Exa.
- O `memoria.md` vai para a API em cada conversa: não ponha nada íntimo.
- Se `APRENDER_MODEL` estiver ligado, fatos que a pessoa contar de si ao bot ficam salvos em `dados/`.
  Avise o pessoal; `/esquecer` apaga os de quem mandar.
- Com `CONVERSA_CLOUDFLARE_MODEL`, a conversa vai para a Cloudflare.
- O contexto fica só na memória e some ao reiniciar.
- A pasta `dados/` guarda a sessão do WhatsApp, que dá acesso à conta. Está fora
  do Git; não copie nem compartilhe.

## Código

```text
src/index.js      entrada: carrega o .env e liga o bot
src/conexao.js    WhatsApp Web, QR e reconexão
src/bot.js        menções, comandos e ativação do grupo
src/defesa.js     proteção contra quem tenta enganar o bot
src/ia.js         conversa e transcrição
src/memoria.js    o que o bot aprende sobre cada um
src/midia.js      figurinhas e áudio
src/limite.js     limites por hora
src/historico.js  contexto da conversa
persona.txt       personalidade do bot
tonho.sh          liga, desliga e acompanha o serviço
test/             testes automáticos
```

Para testar:

```bash
npm test
```

Os testes usam uma API falsa local, sem gastar crédito nem tocar no WhatsApp.

## Créditos e licença

O Tonho é uma versão modificada e reescrita, em dezembro de 2026, de
[monra-legacy](https://github.com/ramon-victor/monra-legacy), criado por
**Ramon Victor** ([@ramon-victor](https://github.com/ramon-victor)).

Licença [GPL-3.0](LICENSE), a mesma do original. Projeto independente, sem vínculo
com o WhatsApp ou a Meta.
