import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { Bot } from "../src/bot.js";
import { carregarConfig, RAIZ } from "../src/config.js";

export const GRUPO = "120363000000000001@g.us";
export const FFMPEG = process.env.FFMPEG || "ffmpeg";

export function pastaTemporaria(t) {
	const pasta = fs.mkdtempSync(path.join(os.tmpdir(), "tonho-teste-"));
	t.after(() => fs.rmSync(pasta, { recursive: true, force: true }));
	return pasta;
}

// Servidor local que imita a API compatível com OpenAI.
export async function apiFalsa(t, responder) {
	const pedidos = [];
	const servidor = http.createServer((req, res) => {
		const partes = [];
		req.on("data", (p) => partes.push(p));
		req.on("end", () => {
			const corpo = Buffer.concat(partes);
			const json = req.headers["content-type"]?.includes("json") ? JSON.parse(corpo) : null;
			const pedido = { url: req.url, chave: req.headers.authorization, corpo, json };
			pedidos.push(pedido);
			const { status = 200, dados } = responder(pedido, pedidos.length);
			res.writeHead(status, { "Content-Type": "application/json" });
			res.end(JSON.stringify(dados));
		});
	});
	await new Promise((ok) => servidor.listen(0, "127.0.0.1", ok));
	t.after(() => servidor.close());
	return { base: `http://127.0.0.1:${servidor.address().port}/v1`, pedidos };
}

export const falar = (texto, fim = "stop") => ({
	dados: { choices: [{ message: { content: texto }, finish_reason: fim }], usage: { prompt_tokens: 10, completion_tokens: 5 } },
});

export function criarBot(t, env = {}) {
	const dados = pastaTemporaria(t);
	const cfg = carregarConfig(
		{ OPENAI_API_KEY: "chave-de-teste", FALLBACK_MODEL: "reserva", FFMPEG, DADOS_DIR: dados, MEMORIA: path.join(dados, "memoria.md"), ...env },
		RAIZ
	);
	const bot = new Bot(cfg);
	bot.definirIds(["5500000000000@c.us", "99887766554433@lid"]);
	bot.grupo = GRUPO;
	return bot;
}

export function mensagem(body, extra = {}) {
	const m = {
		body,
		from: GRUPO,
		fromMe: false,
		timestamp: Math.floor(Date.now() / 1000),
		mentionedIds: [],
		type: "chat",
		hasMedia: false,
		_data: { notifyName: "Ana" },
		respostas: [],
		reacoes: [],
		react: async (e) => void m.reacoes.push(e),
		reply: async (conteudo, _chat, opcoes) => void m.respostas.push({ conteudo, opcoes }),
		getChat: async () => ({ sendStateTyping: async () => {}, clearState: async () => {} }),
		...extra,
	};
	if (extra.citada) {
		m.hasQuotedMsg = true;
		m.getQuotedMessage = async () => extra.citada;
	}
	return m;
}

export const midia = (tipo, mimetype, buffer, extra = {}) =>
	mensagem("", {
		type: tipo,
		hasMedia: true,
		downloadMedia: async () => ({ mimetype, data: buffer.toString("base64") }),
		...extra,
	});
