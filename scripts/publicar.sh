#!/usr/bin/env bash
# Publica na PRODUÇÃO o que está no branch main. Faz backup antes.
set -euo pipefail
cd "$(dirname "$0")/.."
BR=$(git rev-parse --abbrev-ref HEAD)
[ "$BR" = "main" ] || { echo "Você está no branch '$BR'. Faça o merge em main antes (git checkout main && git merge $BR)."; exit 1; }
[ -z "$(git status --porcelain)" ] || { echo "Há mudanças não salvas (git status). Faça commit antes."; exit 1; }
./scripts/backup.sh
docker compose up -d --build
git tag -f "producao-$(date +%Y%m%d-%H%M)" >/dev/null
echo "Publicado. Para voltar atrás: ./scripts/voltar.sh"
