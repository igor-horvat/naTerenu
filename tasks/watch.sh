#!/bin/bash
# Follow the running task live, or replay a finished one.
#   tasks/watch.sh                 -> current task (or the latest log)
#   tasks/watch.sh <log-file-name> -> that log
TASKS="/Users/igorhorvat/_mycode/naTerenu/tasks"
if [ -n "$1" ]; then
  f="$1"; [ -f "$f" ] || f="$TASKS/logs/$1"
elif [ -f "$TASKS/.current" ]; then
  f=$(cat "$TASKS/.current")
else
  f=$(ls -t "$TASKS"/logs/*.jsonl 2>/dev/null | head -1)
fi
[ -f "$f" ] || { echo "no log found"; exit 1; }
echo "== $f"

FILTER='
if .type=="assistant" then
  .message.content[]? |
  if .type=="text" then "\n» " + .text
  elif .type=="tool_use" then "  [" + .name + "] " +
    ((.input.command // .input.file_path // .input.pattern // .input.description // .input.url // "") | tostring | .[0:160])
  else empty end
elif .type=="result" then "\n== finished (" + .subtype + ")"
else empty end'

if [ -f "$TASKS/.current" ] && [ "$(cat "$TASKS/.current")" = "$f" ]; then
  tail -n +1 -f "$f" | jq -r --unbuffered "$FILTER"
else
  jq -r "$FILTER" "$f"
fi