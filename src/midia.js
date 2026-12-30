import { spawn } from "node:child_process";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import sharp from "sharp";

const MAX_PIXELS = 50_000_000;
const MAX_FIGURINHA_ANIMADA = 500 * 1024; // acima disso o WhatsApp recusa

async function ffmpeg(binario, entrada, extensao, argumentos) {
	// Arquivo em vez de pipe: MP4 costuma ter o índice no fim e precisa de seek.
	const pasta = await fs.mkdtemp(path.join(os.tmpdir(), "tonho-"));
	const origem = path.join(pasta, "entrada");
	const destino = path.join(pasta, `saida.${extensao}`);
	try {
		await fs.writeFile(origem, entrada);
		await new Promise((resolve, reject) => {
			const processo = spawn(
				binario,
				["-nostdin", "-hide_banner", "-loglevel", "error", "-y", "-protocol_whitelist", "file", "-i", origem, ...argumentos, destino],
				{ stdio: ["ignore", "ignore", "pipe"], signal: AbortSignal.timeout(60_000), killSignal: "SIGKILL" }
			);
			let erros = "";
			processo.stderr.on("data", (parte) => (erros = (erros + parte).slice(-500)));
			processo.on("error", (erro) =>
				reject(erro.code === "ENOENT" ? new Error("ffmpeg não encontrado. Instale com: sudo apt install ffmpeg") : erro)
			);
			processo.on("close", (codigo) => (codigo === 0 ? resolve() : reject(new Error(`ffmpeg falhou: ${erros.trim()}`))));
		});
		return await fs.readFile(destino);
	} finally {
		await fs.rm(pasta, { recursive: true, force: true });
	}
}

export async function imagemParaFigurinha(imagem) {
	return sharp(imagem, { limitInputPixels: MAX_PIXELS })
		.rotate() // respeita a orientação da câmera
		.resize(512, 512, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } })
		.webp({ quality: 80 })
		.toBuffer();
}

export async function videoParaFigurinha(binario, video) {
	const quadro =
		"fps=12,scale=512:512:force_original_aspect_ratio=decrease,format=rgba,pad=512:512:(ow-iw)/2:(oh-ih)/2:color=#00000000";
	for (const [segundos, qualidade] of [[6, 50], [5, 25], [3, 10]]) {
		const figurinha = await ffmpeg(binario, video, "webp", [
			"-t", String(segundos), "-vf", quadro, "-an", "-c:v", "libwebp", "-q:v", String(qualidade), "-loop", "0",
		]);
		if (figurinha.length <= MAX_FIGURINHA_ANIMADA) return figurinha;
	}
	throw new Error("vídeo pesado demais para virar figurinha");
}

// Figurinha animada vira o primeiro quadro.
export async function figurinhaParaImagem(figurinha) {
	return sharp(figurinha, { limitInputPixels: MAX_PIXELS })
		.flatten({ background: "#ffffff" })
		.png()
		.toBuffer();
}

export async function imagemParaJpeg(imagem) {
	return sharp(imagem, { limitInputPixels: MAX_PIXELS }).jpeg({ quality: 90 }).toBuffer();
}

// Reduz para voz mono e corta no teto, que também é o teto de custo.
export async function prepararAudio(binario, midia, maxSegundos) {
	return ffmpeg(binario, midia, "ogg", [
		"-t", String(maxSegundos), "-vn", "-map", "0:a:0", "-ac", "1", "-ar", "16000", "-c:a", "libopus", "-b:a", "24k",
	]);
}
