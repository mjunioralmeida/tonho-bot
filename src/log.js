const escrever = (nivel, args) =>
	console.log(`[${new Date().toLocaleString("sv-SE")}] ${nivel}`, ...args);

export const log = {
	info: (...args) => escrever("INFO ", args),
	aviso: (...args) => escrever("AVISO", args),
	erro: (...args) => escrever("ERRO ", args),
};
