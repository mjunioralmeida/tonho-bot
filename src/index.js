import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { prepararPasta } from "./arquivos.js";
import { Bot } from "./bot.js";
import { Conexao } from "./conexao.js";
import { carregarConfig, RAIZ } from "./config.js";
import { log } from "./log.js";

const env = path.join(RAIZ, ".env");
if (fs.existsSync(env)) process.loadEnvFile(env);

let cfg;
try {
	cfg = carregarConfig();
} catch (erro) {
	log.erro(erro.message);
	process.exit(1);
}
prepararPasta(cfg.dados);

if (!cfg.ia.chave) log.aviso("Sem OPENAI_API_KEY no .env: só /fig, /img e /reseta vão funcionar.");
if (spawnSync(cfg.ffmpeg, ["-version"]).error) {
	log.aviso("ffmpeg não encontrado: /escreva e figurinha de vídeo não vão funcionar. Instale com: sudo apt install ffmpeg");
}

const conexao = new Conexao(cfg, new Bot(cfg));

// A biblioteca às vezes rejeita promessas internas quando a página recarrega.
// O vigia de conexao.js decide se é caso de reiniciar.
process.on("unhandledRejection", (erro) => log.erro(`Erro não tratado: ${erro?.message ?? erro}`));
for (const sinal of ["SIGINT", "SIGTERM"]) {
	process.on(sinal, () => {
		log.info("Desligando...");
		conexao.parar();
		setTimeout(() => process.exit(0), 15_000).unref();
	});
}

log.info(`Iniciando ${cfg.nome} (limite: ${cfg.limitePorHora} respostas por hora).`);
await conexao.rodar();
log.info("Desligado.");
process.exit(0);
