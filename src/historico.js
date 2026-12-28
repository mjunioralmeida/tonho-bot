// Contexto por grupo, só em memória: guarda apenas o que foi dito ao bot e o
// que ele respondeu, com teto de mensagens.
export class Historico {
	constructor(maximo) {
		this.maximo = maximo;
		this.grupos = new Map();
	}

	ler(grupo) {
		return [...(this.grupos.get(grupo) ?? [])];
	}

	adicionar(grupo, ...mensagens) {
		this.grupos.set(grupo, [...this.ler(grupo), ...mensagens].slice(-this.maximo));
	}

	limpar(grupo) {
		this.grupos.delete(grupo);
	}
}
