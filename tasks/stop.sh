#!/bin/bash
# Stop the running task now. It stays in inprogress/ and the next run continues it.
#   tasks/stop.sh           stop now (cron keeps running every 30 min)
#   tasks/stop.sh --pause   stop now and skip all runs until you delete tasks/PAUSED
TASKS="/Users/igorhorvat/_mycode/naTerenu/tasks"
LOCK="$TASKS/.runner.lock"

if [ "$1" = "--pause" ]; then
  touch "$TASKS/PAUSED"
  echo "Paused: no runs until you delete tasks/PAUSED"
fi

pid=$(cat "$LOCK/pid" 2>/dev/null)
if [ -z "$pid" ] || ! ps -p "$pid" -o command= 2>/dev/null | grep -q runner.sh; then
  echo "Nothing is running."
  exit 0
fi

touch "$TASKS/.stop"
# Runner + everything under it (the Claude session and its commands).
kids() { local p; for p in $(pgrep -P "$1"); do kids "$p"; echo "$p"; done; }
procs="$pid $(kids "$pid")"
kill $procs 2>/dev/null

for _ in $(seq 1 15); do
  alive=""; for p in $procs; do kill -0 "$p" 2>/dev/null && alive="$alive $p"; done
  [ -z "$alive" ] && break
  sleep 1
done
[ -n "$alive" ] && kill -9 $alive 2>/dev/null

rm -rf "$LOCK" "$TASKS/.current" "$TASKS/.stop"
echo "Stopped. The task stays in inprogress/ and continues on the next run:"
ls "$TASKS/inprogress"
