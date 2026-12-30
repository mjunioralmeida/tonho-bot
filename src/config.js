import path from "node:path";
import { fileURLToPath } from "node:url";

export const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

export function carregarConfig(env = process.env, raiz = RAIZ) {
	const texto = (nome, padrao = "") => (env[nome] ?? "").trim() || padrao;
	const inteiro = (nome, padrao) => {
		const valor = Number(texto(nome, String(padrao)));
		if (!Number.isInteger(valor) || valor < 1) {
			throw new Error(`${nome} no .env precisa ser um número inteiro maior que zero.`);
		}
		return valor;
	};
	const semBarra = (url) => url.replace(/\/+$/, "");

	const base = semBarra(texto("OPENAI_API_BASE", "https://api.openai.com/v1"));
	const chave = texto("OPENAI_API_KEY");
	const dados = path.resolve(raiz, texto("DADOS_DIR", "dados"));

	return {
		ia: {
			base,
			chave,
			modelo: texto("MODEL", "gpt-6-luna"),
			reserva: texto("FALLBACK_MODEL"),
			esforco: texto("REASONING_EFFORT"),
			paramTokens: texto("TOKENS_PARAM", "max_completion_tokens"),
			maxTokens: inteiro("MAX_TOKENS", 300),
			// O modelo reserva pode exigir outro esforço e gastar tokens pensando.
			esforcoReserva: texto("FALLBACK_REASONING_EFFORT", texto("REASONING_EFFORT")),
			maxTokensReserva: inteiro("FALLBACK_MAX_TOKENS", inteiro("MAX_TOKENS", 300)),
		},
		transcricao: {
			base: semBarra(texto("TRANSCRICAO_API_BASE", base)),
			chave: texto("TRANSCRICAO_API_KEY", chave),
			modelo: texto("TRANSCRICAO_MODEL", "gpt-transcribe"),
			maxSegundos: inteiro("MAX_AUDIO_SEGUNDOS", 300),
			minutosPorHora: inteiro("MAX_AUDIO_MINUTOS_POR_HORA", 15),
		},
		imagem: {
			base: semBarra(texto("CLOUDFLARE_API_BASE", "https://api.cloudflare.com/client/v4")),
			conta: texto("CLOUDFLARE_ACCOUNT_ID"),
			token: texto("CLOUDFLARE_API_TOKEN"),
			modelo: texto("IMAGEM_MODEL", "@cf/black-forest-labs/flux-2-klein-4b"),
			porHora: inteiro("IMAGENS_POR_HORA", 10),
		},
		// Usa a mesma base e chave da IA; o modelo precisa ter a ferramenta browser_search da Groq.
		pesquisa: {
			modelo: texto("PESQUISA_MODEL"),
			reserva: texto("PESQUISA_FALLBACK_MODEL"),
			porHora: inteiro("PESQUISAS_POR_HORA", 10),
		},
		// Vazio = não aprende sozinho.
		aprender: { modelo: texto("APRENDER_MODEL"), aCada: inteiro("APRENDER_A_CADA", 8) },
		// Modelo da Cloudflare só para a conversa, com a conta do /imagina. Vazio = usa direto o da IA.
		conversaModelo: texto("CONVERSA_CLOUDFLARE_MODEL"),
		limitePorHora: inteiro("LIMITE_POR_HORA", 30),
		limitePorPessoa: inteiro("LIMITE_POR_PESSOA", 15),
		maxHistorico: inteiro("MAX_HISTORICO", 20),
		nome: texto("BOT_NAME", "Tonho"),
		prefixo: texto("PREFIX", "/"),
		fuso: texto("TIMEZONE", "America/Sao_Paulo"),
		grupoId: texto("GRUPO_ID"),
		ffmpeg: texto("FFMPEG", "ffmpeg"),
		persona: path.join(raiz, "persona.txt"),
		memoria: path.resolve(raiz, texto("MEMORIA", "memoria.md")),
		dados,
	};
}
