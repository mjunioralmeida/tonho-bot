import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import fs from "node:fs";
import { test } from "node:test";
import { Conexao, qrDaPagina } from "../src/conexao.js";
import { criarBot } from "./apoio.js";

const pausa = (ms) => new Promise((ok) => setTimeout(ok, ms));

test("reconecta quando cai, quando trava e quando nem abre; QR some ao autenticar", async (t) => {
	const bot = criarBot(t);
	const clientes = [];
	const fabrica = () => {
		const c = new EventEmitter();
		const vez = clientes.push(c);
		c.info = { wid: { _serialized: "5511@c.us" } };
		c.getContactLidAndPhone = async () => [{ lid: "777@lid", pn: "5511@c.us" }];
		c.getState = async () => (vez === 2 ? "TIMEOUT" : "CONNECTED");
		c.initialize = async () => {
			if (vez === 3) throw new Error("net::ERR_INTERNET_DISCONNECTED");
			c.emit("qr", "conteudo-do-qr");
			await pausa(30);
			c.qrExistiu = fs.existsSync(conexao.arquivoQr);
			c.emit("authenticated");
			c.emit("ready");
			if (vez === 1) setTimeout(() => c.emit("disconnected", "CONFLICT"), 20);
		};
		c.destroy = async () => (c.destruido = true);
		return c;
	};
	const conexao = new Conexao(bot.cfg, bot, { fabrica, tempos: { checagem: 20, falhas: 3, recuoMin: 5, recuoMax: 20 } });
	const fim = conexao.rodar();
	await pausa(500);
	assert.equal(clientes.length, 4);
	assert.ok(clientes.slice(0, 3).every((c) => c.destruido) && !clientes[3].destruido);
	assert.ok(clientes[0].qrExistiu && !fs.existsSync(conexao.arquivoQr));
	assert.ok(bot.meusIds.has("777"));
	conexao.parar();
	await fim;
	assert.ok(clientes[3].destruido);
});

test("o QR mostrado é o da página, esperando ela trocar o anterior", async () => {
	const novo = "https://wa.me/settings/linked_devices#2@novo,a,b,c,1";
	const pagina = (...respostas) => ({ pupPage: { evaluate: async () => (respostas.length > 1 ? respostas.shift() : respostas[0]) } });
	assert.equal(await qrDaPagina(pagina("https://wa.me/x#2@velho,a,b,c,1", novo), "2@novo,a,b,c,1", 3, 1), novo);
	assert.equal(await qrDaPagina(pagina(undefined), "2@novo,a,b,c,1", 2, 1), "2@novo,a,b,c,1");
});
