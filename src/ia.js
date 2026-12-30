import { log } from "./log.js";

class ErroApi extends Error {
	constructor(status, detalhe) {
		super(`HTTP ${status}: ${detalhe}`);
		this.status = status;
	}
}

async function chamar(url, chave, corpo, cabecalhos = {}, tempo = 60_000) {
	const resposta = await fetch(url, {
		method: "POST",
		headers: { Authorization: `Bearer ${chave}`, ...cabecalhos },
		body: corpo,
		signal: AbortSignal.timeout(tempo),
	});
	if (!resposta.ok) {
		const texto = await resposta.text().catch(() => "");
		// Em 401 a API pode devolver um pedaço da chave: não vai para o log.
		throw new ErroApi(resposta.status, resposta.status === 401 ? "chave recusada" : texto.slice(0, 300));
	}
	return resposta.json();
}

async function completar(ia, modelo, mensagens) {
	const corpo = { model: modelo, messages: mensagens, [ia.paramTokens]: ia.maxTokens };
	if (ia.esforco) corpo.reasoning_effort = ia.esforco;
	const dados = await chamar(`${ia.base}/chat/completions`, ia.chave, JSON.stringify(corpo), {
		"Content-Type": "application/json",
	});
	const escolha = dados.choices?.[0];
	const texto = escolha?.message?.content?.trim();
	if (!texto) throw new Error(`resposta vazia (finish_reason=${escolha?.finish_reason})`);
	log.info(`IA: ${modelo}, ${dados.usage?.prompt_tokens ?? "?"} tokens de entrada, ${dados.usage?.completion_tokens ?? "?"} de saída`);
	return escolha.finish_reason === "length" ? `${texto}…` : texto;
}

export async function conversar(ia, mensagens) {
	try {
		return await completar(ia, ia.modelo, mensagens);
	} catch (erro) {
		log.aviso(`Modelo ${ia.modelo} falhou: ${erro.message}`);
		// Chave recusada falharia igual no modelo reserva.
		if (!ia.reserva || ia.reserva === ia.modelo || erro.status === 401) throw erro;
		return completar({ ...ia, esforco: ia.esforcoReserva, maxTokens: ia.maxTokensReserva }, ia.reserva, mensagens);
	}
}

export async function transcrever(config, audio) {
	const formulario = new FormData();
	formulario.append("model", config.modelo);
	formulario.append("file", new Blob([audio], { type: "audio/ogg" }), "audio.ogg");
	const dados = await chamar(`${config.base}/audio/transcriptions`, config.chave, formulario, {}, 120_000);
	return (dados.text ?? "").trim();
}
