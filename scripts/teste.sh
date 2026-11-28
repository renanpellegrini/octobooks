#!/usr/bin/env bash
# Sobe o ambiente de TESTE com o código atual e uma cópia fresca dos dados reais.
#   ./scripts/teste.sh          -> copia dados de produção e sobe na porta 8091
#   ./scripts/teste.sh manter   -> sobe sem recopiar (mantém o que você testou)
#   ./scripts/teste.sh parar    -> desliga o teste
set -euo pipefail
cd "$(dirname "$0")/.."
if [ "${1:-}" = "parar" ]; then docker compose -f docker-compose.staging.yml down; exit 0; fi
if [ "${1:-}" != "manter" ]; then
  ./scripts/backup.sh >/dev/null
  LAST=$(ls -1t backups/*.tar.gz | head -1)
  sudo rm -rf data-teste && mkdir data-teste && tar -xzf "$LAST" -C data-teste
  echo "Dados copiados de $LAST"
fi
docker compose -f docker-compose.staging.yml up -d --build
echo "Teste no ar: http://$(hostname):8091  (produção continua intacta na 8090)"
