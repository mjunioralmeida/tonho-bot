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
	echo "Esperando o QR (Ctrl+C sai sem desligar o bot)..."
	local anterior="" atual=""
	while systemctl --user is-active --quiet "$SERVICO"; do
		if [ -f dados/qr.txt ]; then
			atual="$(cat dados/qr.txt 2>/dev/null || true)"
			if [ -n "$atual" ] && [ "$atual" != "$anterior" ]; then
				printf '\n%s\nEscaneie com o número SECUNDÁRIO. O QR se renova sozinho.\n' "$atual"
				anterior="$atual"
			fi
		elif [ -n "$anterior" ]; then
			echo "QR lido ou expirado. Confira com ./tonho.sh logs"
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
