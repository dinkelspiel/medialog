#!/bin/sh
# Dumps the database of the running stack and keeps the last ones. For cron, on the server:
#   15 4 * * * /opt/infra/stacks/medialog/apps/medialog/tools/backup.sh /opt/infra/stacks/medialog/backups
# To put one back (everything logged since is lost):
#   gunzip -c medialog-….sql.gz | docker exec -i medialog-db sh -c 'MYSQL_PWD=$MYSQL_ROOT_PASSWORD mysql -uroot "$MYSQL_DATABASE"'
set -eu
dir=${1:?where to keep the backups}
container=${2:-medialog-db}
keep=${3:-14}

umask 077
mkdir -p "$dir"
file="$dir/medialog-$(date +%Y-%m-%d-%H%M).sql.gz"
docker exec "$container" sh -c 'MYSQL_PWD=$MYSQL_ROOT_PASSWORD exec mysqldump -uroot --single-transaction --no-tablespaces "$MYSQL_DATABASE"' > "$file.part.sql"
# A dump that broke off has no last line, and must not push out a whole one.
tail -n 1 "$file.part.sql" | grep -q '^-- Dump completed' || { echo "The dump is not complete" >&2; rm -f "$file.part.sql"; exit 1; }
gzip -c "$file.part.sql" > "$file"
rm -f "$file.part.sql"
ls -1t "$dir"/medialog-*.sql.gz | tail -n +"$((keep + 1))" | xargs -r rm --
echo "$file"
