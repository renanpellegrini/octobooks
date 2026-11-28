#!/usr/bin/env bash
# Cópia consistente de data/ (banco + capas) para backups/AAAA-MM-DD_HHMM.tar.gz
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p backups
STAMP=$(date +%Y-%m-%d_%H%M)
TMP=$(mktemp -d)
# .backup do SQLite funciona com o app rodando
docker run --rm -v "$PWD/data:/src:ro" -v "$TMP:/dst" alpine:3.20 \
  sh -c "apk add --no-cache sqlite >/dev/null && sqlite3 /src/data.db \".backup /dst/data.db\" && sqlite3 /src/auxiliary.db \".backup /dst/auxiliary.db\" 2>/dev/null; cp -r /src/storage /dst/ 2>/dev/null || true"
tar -czf "backups/octobooks_$STAMP.tar.gz" -C "$TMP" .
sudo rm -rf "$TMP"
ls -1t backups/*.tar.gz | tail -n +15 | xargs -r rm   # mantém os 14 mais recentes
echo "Backup: backups/octobooks_$STAMP.tar.gz"
