import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import sharp from "sharp";
import Util from "whatsapp-web.js/src/util/Util.js";
import { apiFalsa, criarBot, falar, FFMPEG, mensagem, midia, pastaTemporaria } from "./apoio.js";

const gerar = (pasta, nome, args) => {
	const destino = path.join(pasta, nome);
	execFileSync(FFMPEG, ["-loglevel", "error", "-y", ...args, destino]);
	return fs.readFileSync(destino);
};
const foto = () => sharp({ create: { width: 800, height: 400, channels: 3, background: "#d02020" } }).jpeg().toBuffer();
const enviado = (m) => Buffer.from(m.respostas[0].conteudo.data, "base64");

test("/fig na legenda da imagem vira figurinha 512x512 com fundo transparente", async (t) => {
	const m = midia("image", "image/jpeg", await foto(), { body: "/fig" });
	await criarBot(t).receber(m);
	const { conteudo, opcoes } = m.respostas[0];
	const info = await sharp(enviado(m)).metadata();
	t.diagnostic(`saída: ${info.format} ${info.width}x${info.height} alpha=${info.hasAlpha} ${enviado(m).length} bytes`);
	assert.deepEqual([info.format, info.width, info.height, info.hasAlpha], ["webp", 512, 512, true]);
	assert.equal(opcoes.sendMediaAsSticker, true);
	assert.deepEqual(m.reacoes, ["⏳", "✅"]);
	// Passa pela etapa real da biblioteca que grava nome e autor na figurinha.
	const final = await Util.formatToWebpSticker(conteudo, { name: opcoes.stickerName, author: opcoes.stickerAuthor }, null);
	const comExif = await sharp(Buffer.from(final.data, "base64")).metadata();
	assert.ok(comExif.exif?.includes("Tonho"));
});

test("/fig em resposta a vídeo vira figurinha animada de até 500 KB", async (t) => {
	const video = gerar(pastaTemporaria(t), "v.mp4", ["-f", "lavfi", "-i", "testsrc=s=640x360:d=3:r=24", "-c:v", "mpeg4"]);
	const m = mensagem("/fig", { citada: midia("video", "video/mp4", video) });
	await criarBot(t).receber(m);
	const info = await sharp(enviado(m), { animated: true }).metadata();
	t.diagnostic(`saída: ${info.format}, ${info.pages} quadros, ${enviado(m).length} bytes`);
	assert.equal(info.format, "webp");
	assert.ok(info.pages > 10 && enviado(m).length <= 500 * 1024);
});

test("/img transforma figurinha em PNG", async (t) => {
	const webp = await sharp({ create: { width: 512, height: 512, channels: 4, background: "#00ff0080" } }).webp().toBuffer();
	const m = mensagem("/img", { citada: midia("sticker", "image/webp", webp) });
	await criarBot(t).receber(m);
	const info = await sharp(enviado(m)).metadata();
	t.diagnostic(`saída: ${info.format} ${info.width}x${info.height}`);
	assert.deepEqual([info.format, info.width, m.respostas[0].conteudo.mimetype], ["png", 512, "image/png"]);
});

test("/imagina traduz, gera e responde; recusa e limite não geram imagem", async (t) => {
	const png = await sharp({ create: { width: 8, height: 8, channels: 3, background: "red" } }).png().toBuffer();
	const api = await apiFalsa(t, ({ url, json }) => {
		if (url.includes("/ai/run/")) return { dados: { result: { image: png.toString("base64") }, success: true } };
		return falar(json.messages.at(-1).content.includes("pelado") ? "nudez ou conteúdo sexual" : "OK: an astronaut cat");
	});
	const env = { OPENAI_API_BASE: api.base, CLOUDFLARE_API_BASE: api.base, CLOUDFLARE_ACCOUNT_ID: "conta", CLOUDFLARE_API_TOKEN: "tok", IMAGENS_POR_HORA: "1" };
	const bot = criarBot(t, env);
	const pedidos = ["/imagina um gato astronauta", "/imagina fulano pelado", "/imagina um cachorro", "/imagina"].map((p) => mensagem(p));
	for (const m of pedidos) await bot.receber(m);
	const geradas = api.pedidos.filter(({ url }) => url.includes("/ai/run/"));
	assert.equal(geradas.length, 1);
	assert.equal(geradas[0].url, "/v1/accounts/conta/ai/run/@cf/black-forest-labs/flux-2-klein-4b");
	assert.equal(geradas[0].chave, "Bearer tok");
	assert.ok(geradas[0].corpo.includes("an astronaut cat"));
	assert.equal(api.pedidos[0].json.messages.at(-1).content, "um gato astronauta");
	assert.equal(pedidos[0].respostas[0].conteudo.mimetype, "image/jpeg");
	assert.match(pedidos[1].respostas[0].conteudo, /não desenho/);
	assert.match(pedidos[2].respostas[0].conteudo, /desenhei demais/);
	assert.match(pedidos[3].respostas[0].conteudo, /o que desenhar/);
});

test("/escreva converte áudio e vídeo com ffmpeg e manda para a transcrição", async (t) => {
	const api = await apiFalsa(t, () => ({ dados: { text: "oi, tudo bem?" } }));
	const pasta = pastaTemporaria(t);
	const tom = ["-f", "lavfi", "-i", "sine=frequency=440:duration=2"];
	const casos = [
		midia("ptt", "audio/ogg; codecs=opus", gerar(pasta, "a.ogg", [...tom, "-c:a", "libopus"]), { duration: "2" }),
		midia("video", "video/mp4", gerar(pasta, "b.mp4", ["-f", "lavfi", "-i", "testsrc=d=2", ...tom, "-c:v", "mpeg4", "-c:a", "aac"])),
	];
	for (const citada of casos) {
		const m = mensagem("/escreva", { citada });
		await criarBot(t, { OPENAI_API_BASE: api.base }).receber(m);
		assert.equal(m.respostas[0].conteudo, "📝 oi, tudo bem?");
	}
	for (const { url, corpo } of api.pedidos) {
		assert.equal(url, "/v1/audio/transcriptions");
		assert.ok(corpo.includes("gpt-transcribe") && corpo.includes("OggS") && corpo.includes("OpusHead"));
	}
	t.diagnostic(`${api.pedidos.length} envios em ogg/opus: ${api.pedidos.map((p) => p.corpo.length).join(" e ")} bytes`);
});

test("áudio acima do teto é recusado sem baixar nem gastar", async (t) => {
	const citada = midia("ptt", "audio/ogg", Buffer.from(""), { duration: "301", downloadMedia: () => assert.fail("baixou") });
	const m = mensagem("/escreva", { citada });
	await criarBot(t).receber(m);
	assert.match(m.respostas[0].conteudo, /até 5 min/);
});

test("teto de minutos de áudio por hora", async (t) => {
	const api = await apiFalsa(t, () => ({ dados: { text: "oi" } }));
	const audio = gerar(pastaTemporaria(t), "a.ogg", ["-f", "lavfi", "-i", "sine=duration=1", "-c:a", "libopus"]);
	const bot = criarBot(t, { OPENAI_API_BASE: api.base, MAX_AUDIO_MINUTOS_POR_HORA: "9" });
	const respostas = [];
	for (let i = 0; i < 3; i++) {
		const m = mensagem("/escreva", { citada: midia("ptt", "audio/ogg", audio, { duration: "240" }) });
		await bot.receber(m);
		respostas.push(m.respostas[0].conteudo);
	}
	t.diagnostic(respostas.join(" | "));
	assert.equal(api.pedidos.length, 2);
	assert.match(respostas[2], /áudio demais/);
});

test("comando sem mídia explica como usar", async (t) => {
	const bot = criarBot(t);
	for (const c of ["/fig", "/img", "/escreva"]) {
		const m = mensagem(c);
		await bot.receber(m);
		t.diagnostic(`${c} -> ${m.respostas[0].conteudo}`);
		assert.deepEqual(m.reacoes, ["⏳", "❌"]);
	}
});

test("arquivo corrompido e ffmpeg ausente não derrubam o bot", async (t) => {
	const ruim = mensagem("/fig", { citada: midia("image", "image/png", Buffer.from("lixo")) });
	await criarBot(t).receber(ruim);
	const semFfmpeg = mensagem("/escreva", { citada: midia("ptt", "audio/ogg", Buffer.from("x")) });
	await criarBot(t, { FFMPEG: "/nao/existe" }).receber(semFfmpeg);
	assert.deepEqual([ruim.reacoes, semFfmpeg.reacoes], [["⏳", "❌"], ["⏳", "❌"]]);
});
