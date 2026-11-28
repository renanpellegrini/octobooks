#!/usr/bin/env bash
# Desfaz a última publicação: volta o código para a versão anterior e restaura o backup feito antes dela.
set -euo pipefail
cd "$(dirname "$0")/.."
PREV=$(git tag -l 'producao-*' | sort | tail -2 | head -1)
LAST=$(ls -1t backups/*.tar.gz | head -1)
echo "Voltar para o código $PREV e restaurar os dados de $LAST? (s/N)"; read -r OK; [ "$OK" = "s" ] || exit 1
docker compose down
git checkout "$PREV"
sudo rm -rf data && mkdir data && tar -xzf "$LAST" -C data
docker compose up -d --build
echo "Restaurado. Você está em modo 'detached'; volte ao main com: git checkout main"
