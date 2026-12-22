#!/bin/zsh
# Testleri geçirir, derler ve macmini-server'a yayınlar: https://irisverse.kutluhangil.dev (Cloudflare Tunnel).
# Mac'te çalışır: ./scripts/deploy-server.sh  (deploy/tunnel.env Mac'te, git dışı)
set -euo pipefail

root=${0:A:h:h}
host=kutluhan@macmini-server
dir=/srv/data/apps/irisverse
url=https://irisverse.kutluhangil.dev
[[ -f $root/deploy/tunnel.env ]] || { echo "deploy/tunnel.env yok" >&2; exit 1; }

cd "$root"
npm test
npm run build

ssh $host "mkdir -p $dir/site"
rsync -az --delete --exclude '.DS_Store' "$root/dist/" "$host:$dir/site/"
scp -q "$root/deploy/nginx.conf" "$host:$dir/nginx.conf"

docker --context macmini compose -f "$root/deploy/compose.yaml" up -d --remove-orphans

for i in {1..20}; do
  if curl -fsS --max-time 5 "$url/health" >/dev/null 2>&1; then
    echo "canlı: $url"
    exit 0
  fi
  sleep 3
done
echo "sağlık denetimi başarısız" >&2
exit 1
