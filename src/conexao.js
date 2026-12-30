import fs from "node:fs";
import path from "node:path";
import QRCode from "qrcode";
import wwebjs from "whatsapp-web.js";
import { gravarPrivado } from "./arquivos.js";
import { log } from "./log.js";

const { Client, LocalAuth } = wwebjs;
const espera = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const TEMPOS = {
	checagem: 30_000, // intervalo entre verificações
	falhas: 4, // verificações ruins seguidas até reiniciar
	semSinal: 4 * 60_000, // sem QR nem progresso ao iniciar
	recuoMin: 5_000,
	recuoMax: 5 * 60_000,
	avisoQr: 10 * 60_000,
};

export function criarCliente(cfg) {
	return new Client({
		authStrategy: new LocalAuth({ dataPath: path.join(cfg.dados, "sessao") }),
		webVersionCache: { type: "none" },
		// O sandbox do Chrome fica ligado. Os sinais são tratados em index.js.
		puppeteer: { headless: true, handleSIGINT: false, handleSIGTERM: false, handleSIGHUP: false },
	});
}

// O WhatsApp Web passou a pôr um endereço na frente do QR, e a biblioteca (1.34.8)
// ainda monta o formato antigo: o celular lê, mas o vínculo cai com LOGOUT.
// Por isso vale o QR que a própria página mostra. Ver wwebjs/whatsapp-web.js#202000.
export async function qrDaPagina(cliente, qr, tentativas = 10, intervalo = 300) {
	if (!cliente.pupPage) return qr;
	const ref = qr.split(",")[0];
	let pintado;
	for (let i = 0; i < tentativas; i++) {
		pintado = await cliente.pupPage
			.evaluate(() => document.querySelector("[data-ref]")?.getAttribute("data-ref"))
			.catch(() => null);
		// Logo após a troca, a página ainda pode estar com o QR anterior.
		if (pintado?.includes(ref)) return pintado;
		await espera(intervalo);
	}
	return pintado || qr;
}

// Mantém um cliente conectado: quando a sessão cai, derruba o navegador e abre outro.
export class Conexao {
	constructor(cfg, bot, { fabrica = criarCliente, tempos = {} } = {}) {
		this.cfg = cfg;
		this.bot = bot;
		this.fabrica = fabrica;
		this.t = { ...TEMPOS, ...tempos };
		this.arquivoQr = path.join(cfg.dados, "qr.txt");
		this.parando = false;
		this.ultimoAvisoQr = 0;
		this.vezQr = 0;
	}

	async rodar() {
		let recuo = this.t.recuoMin;
		while (!this.parando) {
			const { motivo, conectou } = await this.sessao();
			if (this.parando) break;
			if (conectou) recuo = this.t.recuoMin;
			log.aviso(`Conexão encerrada (${motivo}). Nova tentativa em ${Math.round(recuo / 1000)}s.`);
			await espera(recuo);
			recuo = Math.min(recuo * 2, this.t.recuoMax);
		}
	}

	async sessao() {
		const cliente = this.fabrica(this.cfg);
		this.cliente = cliente;
		let conectou = false;
		let falhas = 0;
		let ultimoSinal = Date.now();
		let vigia;

		const motivo = await new Promise((cair) => {
			this.cair = cair;
			const sinal = () => (ultimoSinal = Date.now());
			cliente.on("qr", (qr) => {
				sinal();
				const vez = ++this.vezQr;
				qrDaPagina(cliente, qr)
					// Descarta se já chegou outro QR ou se o aparelho conectou nesse meio-tempo.
					.then((atual) => (vez === this.vezQr ? this.mostrarQr(atual) : undefined))
					.catch((erro) => log.erro(`QR: ${erro.message}`));
			});
			cliente.on("loading_screen", sinal);
			cliente.on("authenticated", () => {
				sinal();
				this.apagarQr();
				log.info("Sessão autenticada.");
			});
			cliente.on("auth_failure", (m) => cair(`falha de autenticação: ${m}`));
			cliente.on("disconnected", (razao) => {
				if (razao !== "LOGOUT") return cair(razao);
				log.aviso("O WhatsApp desvinculou este aparelho. Será preciso escanear o QR de novo.");
				// A biblioteca apaga a sessão logo depois deste evento.
				setTimeout(() => cair("aparelho desvinculado"), 5_000);
			});
			cliente.on("ready", async () => {
				try {
					const meu = cliente.info.wid._serialized;
					const [par] = await cliente.getContactLidAndPhone([meu]).catch(() => []);
					if (!par?.lid) log.aviso("Não descobri meu LID: menções podem falhar. Digitar @" + this.cfg.nome + " funciona.");
					this.bot.definirIds([meu, par?.lid, par?.pn].filter(Boolean));
					conectou = true;
					log.info(`${this.cfg.nome} está no ar.`);
					if (!this.bot.grupo) log.aviso(`Nenhum grupo ativado. Mande no grupo: ${this.bot.comandoAtivar}`);
				} catch (erro) {
					cair(`erro ao iniciar: ${erro?.message ?? erro}`);
				}
			});
			cliente.on("message", (mensagem) => this.bot.receber(mensagem));

			cliente.initialize().then(
				() => cliente.pupBrowser?.once("disconnected", () => cair("o navegador fechou")),
				(erro) => cair(`erro ao abrir o WhatsApp Web: ${erro?.message ?? erro}`)
			);

			vigia = setInterval(async () => {
				if (!conectou) {
					if (Date.now() - ultimoSinal > this.t.semSinal) cair("sem sinal do WhatsApp Web");
					return;
				}
				const estado = await Promise.race([
					cliente.getState().catch(() => null),
					espera(this.t.checagem / 2).then(() => null),
				]);
				falhas = estado === "CONNECTED" ? 0 : falhas + 1;
				if (falhas >= this.t.falhas) cair(`sem conexão (${estado ?? "sem resposta"})`);
			}, this.t.checagem);
		});

		clearInterval(vigia);
		this.apagarQr();
		await this.fechar(cliente);
		return { motivo, conectou };
	}

	async fechar(cliente) {
		const processo = cliente.pupBrowser?.process?.();
		await Promise.race([Promise.resolve(cliente.destroy()).catch(() => {}), espera(10_000)]);
		if (processo && processo.exitCode === null && processo.signalCode === null) processo.kill("SIGKILL");
	}

	async mostrarQr(qr) {
		// "terminal" fixa preto no branco: em tema escuro o QR invertido não é lido.
		const desenho = await QRCode.toString(qr, { type: "terminal", small: true, errorCorrectionLevel: "L" });
		gravarPrivado(this.arquivoQr, desenho);
		if (process.stdout.isTTY) {
			log.aviso("ESCANEIE O QR com o número SECUNDÁRIO (nunca o principal ou o da empresa):");
			console.log(desenho);
		} else if (Date.now() - this.ultimoAvisoQr > this.t.avisoQr) {
			// Em segundo plano o QR muda a cada poucos segundos: o log só avisa.
			this.ultimoAvisoQr = Date.now();
			log.aviso("PRECISA ESCANEAR O QR. Rode ./tonho.sh qr e use o número SECUNDÁRIO.");
		}
	}

	apagarQr() {
		this.vezQr++;
		fs.rmSync(this.arquivoQr, { force: true });
	}

	parar() {
		this.parando = true;
		this.cair?.("desligando");
	}
}
