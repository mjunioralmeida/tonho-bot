import { gravarPrivado, lerJson } from "./arquivos.js";

const HORA = 60 * 60 * 1000;

// Janela deslizante: nunca mais que `maximo` (respostas, ou segundos de áudio)
// em 60 minutos seguidos.
// Fica em disco para que reiniciar o bot não zere a contagem.
export class Limite {
	constructor(maximo, arquivo, agora = Date.now) {
		this.maximo = maximo;
		this.arquivo = arquivo;
		this.agora = agora;
		const salvo = lerJson(arquivo, {});
		this.usos = Array.isArray(salvo.usos) ? salvo.usos : [];
		this.avisadoEm = Number(salvo.avisadoEm) || 0;
	}

	// "ok": pode responder. "avisar": estourou, avise agora. "calado": já avisou.
	pedir(peso = 1) {
		const t = this.agora();
		this.usos = this.usos.filter((uso) => t - uso.t < HORA);
		let resultado = "calado";
		const gasto = this.usos.reduce((soma, uso) => soma + uso.peso, 0);
		if (gasto + peso <= this.maximo) {
			this.usos.push({ t, peso });
			resultado = "ok";
		} else if (t - this.avisadoEm >= HORA) {
			this.avisadoEm = t;
			resultado = "avisar";
		}
		gravarPrivado(this.arquivo, JSON.stringify({ usos: this.usos, avisadoEm: this.avisadoEm }));
		return resultado;
	}

	minutosParaLiberar() {
		if (!this.usos.length) return 0;
		return Math.max(1, Math.ceil((this.usos[0].t + HORA - this.agora()) / 60000));
	}
}

// A mesma janela, contada por pessoa, para ninguém gastar sozinho a cota do grupo.
export class LimitePorPessoa {
	constructor(maximo, arquivo, agora = Date.now) {
		this.maximo = maximo;
		this.arquivo = arquivo;
		this.agora = agora;
		const salvo = lerJson(arquivo, {});
		this.pessoas = new Map(Object.entries(salvo && typeof salvo === "object" ? salvo : {}));
	}

	// "ok", "avisar" ou "calado", como no Limite. Só consulta: quem conta o uso é registrar().
	consultar(quem) {
		const t = this.agora();
		const { usos = [], avisadoEm = 0 } = this.pessoas.get(quem) ?? {};
		if (usos.filter((uso) => t - uso < HORA).length < this.maximo) return "ok";
		if (t - avisadoEm < HORA) return "calado";
		this.pessoas.set(quem, { usos, avisadoEm: t });
		this.gravar();
		return "avisar";
	}

	registrar(quem) {
		const { usos = [], avisadoEm = 0 } = this.pessoas.get(quem) ?? {};
		this.pessoas.set(quem, { usos: [...usos, this.agora()], avisadoEm });
		this.gravar();
	}

	minutosParaLiberar(quem) {
		const t = this.agora();
		const usos = (this.pessoas.get(quem)?.usos ?? []).filter((uso) => t - uso < HORA);
		return usos.length ? Math.max(1, Math.ceil((usos[0] + HORA - t) / 60000)) : 0;
	}

	gravar() {
		const t = this.agora();
		for (const [quem, { usos, avisadoEm }] of this.pessoas) {
			const recentes = usos.filter((uso) => t - uso < HORA);
			if (recentes.length || t - avisadoEm < HORA) this.pessoas.set(quem, { usos: recentes, avisadoEm });
			else this.pessoas.delete(quem);
		}
		gravarPrivado(this.arquivo, JSON.stringify(Object.fromEntries(this.pessoas)));
	}
}
