import fs from "node:fs";
import path from "node:path";

// Tudo em dados/ é privado (sessão do WhatsApp, QR, id do grupo).
export function prepararPasta(pasta) {
	fs.mkdirSync(pasta, { recursive: true, mode: 0o700 });
	fs.chmodSync(pasta, 0o700);
}

export function lerJson(arquivo, padrao) {
	try {
		return JSON.parse(fs.readFileSync(arquivo, "utf8"));
	} catch {
		return padrao;
	}
}

export function gravarPrivado(arquivo, conteudo) {
	prepararPasta(path.dirname(arquivo));
	const temporario = `${arquivo}.tmp`;
	fs.writeFileSync(temporario, conteudo, { mode: 0o600 });
	fs.renameSync(temporario, arquivo);
}
