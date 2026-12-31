#!/bin/sh
# Copies new database backups off the server and deletes off-site copies older
# than 15 days, so names that were anonymised do not live on there.
#   deploy/offsite-backup.sh remote:frisor-backups     (an rclone remote)
set -eu
remote="${1:?Usage: offsite-backup.sh <rclone remote:path>}"
backups="$(dirname "$0")/../backups"

# If the nightly backup has stopped, the old off-site copies are all there is.
if [ -z "$(find "$backups" -name 'frisor-*.sql.gz' -mtime -2)" ]; then
  echo "No backup from the last two days: nothing copied, nothing deleted" >&2
  exit 1
fi

rclone copy "$backups" "$remote" --include 'frisor-*.sql.gz' --max-age 48h
rclone delete "$remote" --include 'frisor-*.sql.gz' --min-age 15d
