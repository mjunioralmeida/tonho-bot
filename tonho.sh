#!/usr/bin/env bash
# Liga, desliga e acompanha o bot como serviço do seu usuário (systemd, sem sudo).
set -euo pipefail
cd "$(dirname "$(readlink -f "$0")")"

SERVICO=tonho-bot
UNIDADE="${XDG_CONFIG_HOME:-$HOME/.config}/systemd/user/$SERVICO.service"

instalar() {
	[ -d node_modules ] || { echo "Rode npm install antes."; exit 1; }
	[ -f .env ] || { echo "Crie o .env antes: cp .env.example .env"; exit 1; }
	mkdir -p "$(dirname "$UNIDADE")"
	cat > "$UNIDADE" <<UNIT
[Unit]
Description=Tonho, bot de WhatsApp do grupo

[Service]
WorkingDirectory=$PWD
ExecStart="$(command -v node)" "$PWD/src/index.js"
Restart=on-failure
RestartSec=15
TimeoutStopSec=25

[Install]
WantedBy=default.target
UNIT
	systemctl --user daemon-reload
}

mostrar_qr() {
	local anterior="" atual="" estado="" desde
	desde="@$(date +%s)"
	# Redesenha por cima, sem rolar a tela: só os pontos do QR mudam.
	pintar() { printf '\033[H%s\033[J\n' "${1//$'\n'/$'\033[K\n'}"; }
	printf '\033[2J'
	pintar "Esperando o QR (Ctrl+C sai sem desligar o bot)..."
	while systemctl --user is-active --quiet "$SERVICO"; do
		atual="$(cat dados/qr.txt 2>/dev/null || true)"
		if [ -n "$atual" ]; then
			if [ "$atual" != "$anterior" ]; then
				pintar "$atual"$'\n'"Escaneie com o número SECUNDÁRIO. O QR se renova sozinho."$'\n'"Atualizado às $(date +%T). Ctrl+C sai sem desligar o bot."
				anterior="$atual"
				estado=qr
			fi
		elif [ "$estado" = qr ]; then
			pintar "QR lido ou expirado. Aguardando o WhatsApp..."
			anterior=""
			estado=aguardando
		fi
		if [ "$estado" = aguardando ] && grep -q "está no ar" <<< "$(journalctl --user -u "$SERVICO" --since "$desde" -o cat --no-pager)"; then
			pintar "Conectado! O código para ativar o grupo está em ./tonho.sh logs"
			return
		fi
		sleep 1
	done
	echo "O bot não está rodando. Ligue com ./tonho.sh start"
}

guardar_chave() {
	[ -f .env ] || cp .env.example .env
	chmod 600 .env
	local chave=""
	read -rsp "Cole a chave de IA e aperte Enter (ela não aparece na tela): " chave
	echo
	[[ "$chave" =~ ^[A-Za-z0-9._-]{20,}$ ]] || { echo "Isso não parece uma chave. Nada foi alterado."; exit 1; }
	local novo
	novo="$(mktemp .env.XXXXXX)"
	{ grep -v '^OPENAI_API_KEY=' .env || true; printf 'OPENAI_API_KEY=%s\n' "$chave"; } > "$novo"
	mv "$novo" .env
	echo "Chave salva no .env."
}

case "${1:-}" in
	chave)   guardar_chave; "$0" start ;;
	start)   instalar; systemctl --user enable --quiet "$SERVICO"; systemctl --user restart "$SERVICO"; echo "Ligado. Primeira vez? Rode ./tonho.sh qr" ;;
	stop)    systemctl --user disable --quiet --now "$SERVICO"; echo "Desligado." ;;
	status)  systemctl --user status "$SERVICO" --no-pager -n 5 ;;
	logs)    journalctl --user -u "$SERVICO" -n 100 -f ;;
	qr)      mostrar_qr ;;
	remover) systemctl --user disable --quiet --now "$SERVICO" 2>/dev/null || true; rm -f "$UNIDADE"; systemctl --user daemon-reload; echo "Serviço removido. A pasta do projeto continua aqui." ;;
	*)       echo "Uso: ./tonho.sh start | stop | status | logs | qr | chave | remover"; exit 1 ;;
esac
