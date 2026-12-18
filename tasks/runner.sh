#!/bin/bash
# Claude task runner. Cron runs it at :00 and :30; manual run: bash runner.sh
# Each run does ONE task, then exits (bash runner.sh --alongside: only a research task, see below):
#   1. skip everything if the usage limit is still active, or while tasks/PAUSED (this project) or
#      myTasks/agent/PAUSED_ALL (every project: agent/bin/stopAll.sh) is there, or a planned pause
#      (myTasks/agent/PAUSE_AT: agent/bin/stopAll.sh --at, the app) has started
#   2. an unfinished session in inprogress/ first (/compact, then continue)
#   3. otherwise the task in todo/ with the lowest number (then files without a number, oldest first)
# Hitting the usage limit stops the run; the next run continues the same session.
# At 90% of the 5-hour usage (STOP_AT_5H) or 95% of the 7-day usage (STOP_AT_7D), the runner stops the
# session itself, runs /compact in it right away and starts nothing until that window resets (.limit_until).
# Spend all (myTasks/agent/SPEND_ALL, made by agent/bin/resumeAll.sh --spend-all): until the time in it (the
# weekly reset) there is no 95% stop for the 7 days; the task runs until Claude itself refuses (the real limit).
# Model: the task's own model: line, else "model" in myTasks/agent/schedule.json (one setting for every project,
# read once per task start), else none (Claude Code's default).
# Alongside (task 30): a task with `alongside: true` in its header (only research tasks, made by the app) runs alone:
# `runner.sh --alongside` (myTasks/agent/dispatch.sh starts it so, at the next check, even when atOnce is reached or the
# project is off) runs only such a task (its unfinished session in inprogress/ first, then the lowest number in todo/)
# and never another one; without one it does nothing. While it runs, .runner.lock/alongside names it (dispatch.sh: not
# counted toward atOnce), and its end line in cron.log says "alongside, no chain after it" (no tasksPerRun chain).
# Master copy: myTasks/agent/runner/runner.sh (agent/bin/updateRunners.sh puts it in every project).

# ---------- config ----------
TASKS="/Users/igorhorvat/_mycode/naTerenu/tasks"
DEFAULT_DIR="/Users/igorhorvat/_mycode/naTerenu"        # used when a task has no dir:
COMPACT_OVER=200000   # continue an interrupted session without /compact below this many context tokens
STOP_AT_5H=0.90       # stop + /compact when the 5-hour usage reaches this (0.90 = 90%)
STOP_AT_7D=0.95       # stop + /compact when the 7-day usage reaches this (0.95 = 95%)
PAUSED_ALL="${PAUSED_ALL:-$HOME/_mycode/myTasks/agent/PAUSED_ALL}"   # every project's switch (stopAll.sh); override for tests
PAUSE_AT="${PAUSE_AT:-$HOME/_mycode/myTasks/agent/PAUSE_AT}"         # a planned pause for every project (stopAll.sh --at); override for tests
SPEND_ALL="${SPEND_ALL:-$HOME/_mycode/myTasks/agent/SPEND_ALL}"      # no 7-day stop until its time (resumeAll.sh --spend-all); override for tests
SCHEDULE="${SCHEDULE:-$HOME/_mycode/myTasks/agent/schedule.json}"    # its "model" = the model of a task without model: (the app's Order); override for tests
export CLAUDE_CONFIG_DIR="$HOME/.claude-igor.ihorvat"   # same account/history as VS Code
export PATH="$HOME/.nvm/versions/node/v22.21.1/bin:/opt/homebrew/bin:/opt/homebrew/sbin:/usr/local/bin:/usr/local/mysql/bin:$HOME/bin:/usr/bin:/bin:/usr/sbin:/sbin"
# ----------------------------

# Cron can't read the Keychain login, so use a long-lived token from `claude setup-token`.
TOKEN_FILE="$HOME/.claude-tasks-token"
[ -s "$TOKEN_FILE" ] && export CLAUDE_CODE_OAUTH_TOKEN="$(tr -d '[:space:]' < "$TOKEN_FILE")"

TODO="$TASKS/todo"; INPROG="$TASKS/inprogress"; DONE="$TASKS/done"
QUEST="$TASKS/questions"; FAILED="$TASKS/failed"; LOGS="$TASKS/logs"
LIMIT_FILE="$TASKS/.limit_until"
mkdir -p "$TODO" "$INPROG" "$DONE" "$QUEST" "$FAILED" "$LOGS"

# --alongside (task 30, dispatch.sh): run only a task with `alongside: true` (a research task), nothing else.
ALONGSIDE=0; [ "${1:-}" = --alongside ] && ALONGSIDE=1

# RUNNER_TEST=1 is for agent/test/runner only: no internet check, no notifications, log checked every second.
POLL=10; [ "$RUNNER_TEST" = 1 ] && POLL=1

log()    { echo "[$(date '+%Y-%m-%d %H:%M:%S')] $*"; }
notify() { [ "$RUNNER_TEST" = 1 ] && return 0; osascript -e "display notification \"$2\" with title \"$1\"" >/dev/null 2>&1 || true; }
when() {         # epoch -> "18:00" today, else "Sat 31.10. 09:00"
  if [ "$(date -r "$1" +%Y%m%d)" = "$(date +%Y%m%d)" ]; then date -r "$1" '+%H:%M'
  else date -r "$1" '+%a %d.%m. %H:%M'; fi
}

# Claude binary: CLAUDE_BIN env, then PATH, then newest VS Code extension binary.
CLAUDE="${CLAUDE_BIN:-$(command -v claude)}"
if [ -z "$CLAUDE" ]; then
  ext=$(ls -td "$HOME"/.vscode/extensions/anthropic.claude-code-*/ 2>/dev/null | head -1)
  CLAUDE="${ext}resources/native-binary/claude"
fi
[ -x "$CLAUDE" ] || { log "claude binary not found"; exit 1; }

# Usage limit still active from an earlier run -> start nothing this hour.
if [ -f "$LIMIT_FILE" ]; then
  until=$(cat "$LIMIT_FILE")
  if [ "$(date +%s)" -lt "${until:-0}" ]; then
    log "usage limit until $(date -r "$until" '+%Y-%m-%d %H:%M'), skipping"; exit 0
  fi
  rm -f "$LIMIT_FILE"
fi

# tasks/PAUSED (created by `stop.sh --pause`) -> no runs until it is deleted.
[ -f "$TASKS/PAUSED" ] && { log "PAUSED file present, skipping"; exit 0; }
# myTasks/agent/PAUSED_ALL (agent/bin/stopAll.sh, the app's Pause all) -> no runs in any project until it
# is deleted (agent/bin/resumeAll.sh). Checked again right before a task starts (can_start).
[ -e "$PAUSED_ALL" ] && { log "everything is paused (PAUSED_ALL), skipping"; exit 0; }
# myTasks/agent/PAUSE_AT (agent/bin/stopAll.sh --at, the app's "From a date and time…"): a planned pause. Line 1 its
# start, line 2 its end or empty (epoch seconds). From the start until the end (no end: until it is removed, Resume
# all) no run starts; what runs then finishes its task. An end that has passed = no plan. A start that can't be read
# counts from the file's time. Checked again right before a task starts (can_start).
planned_pause() {  # true while a plan has started; PLANNED = the words for the log
  local l1="" l2="" from until now
  [ -e "$PAUSE_AT" ] || return 1
  { IFS= read -r l1; IFS= read -r l2; } 2>/dev/null < "$PAUSE_AT"
  l1="${l1//[[:space:]]/}"; l2="${l2//[[:space:]]/}"; now=$(date +%s)
  if [[ "$l1" =~ ^[0-9]+$ ]]; then from=$l1
  else
    from=$(stat -f %m "$PAUSE_AT" 2>/dev/null); [[ "$from" =~ ^[0-9]+$ ]] || from=0
    log "PAUSE_AT's start can't be read, so it counts from its file time"
  fi
  until=""; [[ "$l2" =~ ^[0-9]+$ ]] && until=$l2
  [ -n "$until" ] && [ "$now" -ge "$until" ] && return 1
  [ "$now" -ge "$from" ] || return 1
  PLANNED="no new tasks since $(when "$from") (PAUSE_AT, planned, until $([ -n "$until" ] && when "$until" || echo "Resume all"))"
}
planned_pause && { log "$PLANNED, skipping"; exit 0; }

# myTasks/agent/SPEND_ALL (agent/bin/resumeAll.sh --spend-all): its first line is the weekly reset (epoch seconds).
# Until then the 7-day window has no stop: what is left of the week gets used, and when Claude refuses (the real
# limit) the task is paused as usual and waits for the reset. The 5-hour stop stays (when Claude reports that window).
spend=""; { read -r spend < "$SPEND_ALL"; } 2>/dev/null
if [[ "$spend" =~ ^[0-9]+$ ]] && [ "$(date +%s)" -lt "$spend" ]; then
  log "spending all of the week until $(date -r "$spend" '+%Y-%m-%d %H:%M') (SPEND_ALL): no stop at $(awk -v s="$STOP_AT_7D" 'BEGIN { printf "%d", s * 100 + 0.5 }')% of the 7 days"
  STOP_AT_7D=100   # never reached (the usage is 0 to 1)
fi

# Stop request from stop.sh, Pause all, and the internet check before each task.
STOP_FILE="$TASKS/.stop"
online() { [ "$RUNNER_TEST" = 1 ] && return 0; curl -s -o /dev/null --max-time 15 https://api.anthropic.com; }
can_start() {
  [ -f "$STOP_FILE" ] && { log "stop requested"; return 1; }
  [ -e "$PAUSED_ALL" ] && { log "everything is paused (PAUSED_ALL), skipping"; return 1; }
  planned_pause && { log "$PLANNED, skipping"; return 1; }
  online || { log "no internet, skipping"; return 1; }
}

# One runner at a time.
LOCK="$TASKS/.runner.lock"
if ! mkdir "$LOCK" 2>/dev/null; then
  pid=$(cat "$LOCK/pid" 2>/dev/null)
  # After a reboot the old pid can belong to another process, so check it really is the runner.
  if [ -n "$pid" ] && ps -p "$pid" -o command= 2>/dev/null | grep -q runner.sh; then log "already running (pid $pid)"; exit 0; fi
  rm -rf "$LOCK"; mkdir "$LOCK" || exit 1
fi
echo $$ > "$LOCK/pid"
trap 'rm -rf "$LOCK" "$TASKS/.current" "$STOP_FILE"; find "$LOGS" -name "*.err" -empty -delete' EXIT

# --- frontmatter helpers ("key: value" lines between --- markers) ---
fm_get() {  # file key
  awk -v k="$2" 'NR==1 && $0!="---"{exit} NR>1 && $0=="---"{exit}
    NR>1 && index($0, k":")==1 { sub("^" k ":[ \t]*", ""); print; exit }' "$1"
}
fm_set() {  # file key value
  local f="$1" k="$2" v="$3" tmp="$1.tmp.$$"
  if [ "$(head -1 "$f")" = "---" ]; then
    awk -v k="$k" -v v="$v" 'NR==1{print;next}
      !end && $0=="---" { if(!found) print k ": " v; print; end=1; next }
      !end && index($0, k":")==1 { print k ": " v; found=1; next }
      {print}' "$f" > "$tmp"
  else
    { printf -- '---\n%s: %s\n---\n\n' "$k" "$v"; cat "$f"; } > "$tmp"
  fi
  mv "$tmp" "$f"
}
move_to() {  # file dir -> prints new path (adds timestamp if the name is taken)
  local f="$1" d="$2" base dest
  base=$(basename "$f"); dest="$d/$base"
  [ -e "$dest" ] && dest="$d/${base%.*}.$(date +%Y%m%d-%H%M%S).${base##*.}"
  mv "$f" "$dest"; echo "$dest"
}

PROTOCOL='You are running unattended from the task queue in naTerenu/tasks (nobody is watching live; the user reads the result later).
- Do the whole task end to end. For small choices pick a sensible default and mention it in your summary.
- If you reach a decision only the user can make, or you are blocked (missing access, unclear goal, risky step), stop and ask: list numbered questions.
- Do not commit, push, deploy, delete data or send anything off this machine unless the task explicitly says so.
- Do not schedule wakeups, loops or cron jobs. If you start background agents or commands, wait for all of them before your final message; nothing may still be running when you write the STATUS line.
- Finish with a short summary of what you did (files changed, how to check it). The very last line of your final message must be exactly one of:
STATUS: DONE
STATUS: QUESTIONS
STATUS: FAILED'

# The session's own result. A background task finishing after it adds an empty
# "task-notification" result at the end, so skip those (fall back to the last one).
last_result() {
  local r
  r=$(jq -c 'select(.type=="result" and .origin.kind != "task-notification")' "$1" 2>/dev/null | tail -1)
  [ -n "$r" ] || r=$(jq -c 'select(.type=="result")' "$1" 2>/dev/null | tail -1)
  printf '%s\n' "$r"
}

# true when a failed run was caused by the usage limit
# (real message seen: "You've hit your session limit · resets 1:50am", api_error_status 429)
LIMIT_RE='usage limit|session limit|weekly limit|hit your .{0,20}limit|limit reached|rate.?limit'
hit_limit() {  # result-json errfile
  [ "$(printf '%s' "$1" | jq -r '.api_error_status // empty' 2>/dev/null)" = 429 ] && return 0
  printf '%s' "$1" | grep -qiE "$LIMIT_RE" && return 0
  grep -qiE "$LIMIT_RE" "$2" 2>/dev/null
}
run_failed() { [ -z "$1" ] || [ "$(echo "$1" | jq -r '.is_error // false')" = true ] || [ "$2" -ne 0 ]; }
auth_failed() { printf '%s' "$1" | grep -qiE 'not logged in|please run /login|authentication_failed|invalid api key|oauth token'; }

# Not logged in: put the task back untouched and stop the run (nothing is marked failed).
auth_stop() {  # file how
  [ "$2" = new ] && fm_set "$1" session ""
  fm_set "$1" state waiting-login
  [ "$2" = continue ] || move_to "$1" "$TODO" >/dev/null
  log "not logged in - stopped. Create $TOKEN_FILE with: claude setup-token"
  notify "Claude tasks: not logged in" "Run claude setup-token (see tasks/README.md)"
}

net_failed() {  # result-json errfile
  local p='connection error|econnrefused|econnreset|enotfound|etimedout|getaddrinfo|fetch failed|socket hang up|network|unable to connect'
  printf '%s' "$1" | grep -qiE "$p" && return 0
  grep -qiE "$p" "$2" 2>/dev/null
}
no_session() { printf '%s' "$1" | grep -qi 'no conversation found' || grep -qi 'no conversation found' "$2" 2>/dev/null; }

# Cases where the run must stop and the task must NOT be marked failed.
# Returns 0 when one was handled (the caller then returns 2 and the run ends).
handle_interrupt() {  # file how result-json rc logfile
  local f="$1" how="$2" res="$3" rc="$4" err="$5.err" n; n=$(basename "$1")
  if [ -f "$STOP_FILE" ]; then
    fm_set "$f" state stopped; log "stopped by stop.sh, $n stays in inprogress/"; return 0
  fi
  # killed by a signal (129 = terminal closed / HUP, 130 = Ctrl+C, 143 = kill): not the task's fault
  case "$rc" in 129|130|143)
    fm_set "$f" state interrupted; log "claude was killed (exit $rc), $n stays in inprogress/"; return 0;;
  esac
  run_failed "$res" "$rc" || return 1
  if auth_failed "$res"; then auth_stop "$f" "$how"; return 0; fi
  if hit_limit "$res" "$err"; then pause_task "$f" "$res" "$5"; return 0; fi
  if net_failed "$res" "$err" || ! online; then
    fm_set "$f" state offline; log "no internet, $n stays in inprogress/"; return 0
  fi
  if no_session "$res" "$err"; then
    # stopped before the session was saved: start it fresh
    fm_set "$f" session ""; fm_set "$f" state ""; move_to "$f" "$TODO" >/dev/null
    log "session not found, $n back to todo/"; return 0
  fi
  return 1
}

pause_task() {  # file result-json logfile
  local until
  # reset time: the rejected rate_limit_event in the session log, else "|<epoch>" in the message
  until=$(jq -r 'select(.type=="rate_limit_event" and .rate_limit_info.status=="rejected") | .rate_limit_info.resetsAt // empty' "$3" 2>/dev/null | tail -1)
  [ -n "$until" ] || until=$(printf '%s' "$2" | grep -Eo '\|[0-9]{10}' | tr -d '|' | head -1)
  set_limit_until "$until"
  fm_set "$1" state paused
  printf '\n## Paused %s · usage limit%s\nThe next run continues this session (after /compact).\n' \
    "$(date '+%Y-%m-%d %H:%M')" "${until:+ (resets $(date -r "$until" '+%H:%M'))}" >> "$1"
  log "usage limit hit, paused $(basename "$1")"
  notify "Claude task paused" "Usage limit - continues next run"
}

# Write the reset time to .limit_until, keeping a later one that is already there
# (e.g. the 7-day reset when the 5-hour limit is hit after a 90% stop).
set_limit_until() {  # epoch
  local old; old=$(cat "$LIMIT_FILE" 2>/dev/null)
  [ -n "$1" ] && [ "$1" -gt 0 ] 2>/dev/null || return 0
  [ "${old:-0}" -gt "$1" ] 2>/dev/null && return 0
  echo "$1" > "$LIMIT_FILE"
}

# --- usage stop (90% of 5 hours, 95% of 7 days) ---
# The usage windows at or over their stop (STOP_AT_5H, STOP_AT_7D) in the log after line FROM, one per
# window: "<window> <percent> <resetsAt>", window = five_hour | seven_day. Every rate_limit_event has
# both windows under unifiedWindows; without them, the top-level utilization is for rateLimitType.
usage_over() {  # logfile from-line
  tail -n +"$(( $2 + 1 ))" "$1" 2>/dev/null | jq -rRn --argjson m5 "$STOP_AT_5H" --argjson m7 "$STOP_AT_7D" '
    [ inputs | fromjson? | select(.type == "rate_limit_event") | .rate_limit_info
      | if .unifiedWindows then .unifiedWindows | to_entries[] | {w: .key, u: .value.utilization, r: .value.resetsAt}
        else {w: .rateLimitType, u: .utilization, r: .resetsAt} end
      | select((.w == "five_hour" and (.u // 0) >= $m5) or (.w == "seven_day" and (.u // 0) >= $m7)) ]
    | group_by(.w)[] | "\(.[0].w) \(map(.u) | max * 100 | round) \(map(.r // 0) | max)"' 2>/dev/null
}
usage_stop_pct() {  # USAGE_OVER lines -> the stop (in %) of the window we wait for (the latest reset)
  local w; w=$(printf '%s\n' "$1" | awk 'NF && $3 >= m { m = $3; w = $1 } END { print w }')
  awk -v s="$([ "$w" = seven_day ] && echo "$STOP_AT_7D" || echo "$STOP_AT_5H")" 'BEGIN { printf "%d", s * 100 + 0.5 }'
}
usage_text() {   # USAGE_OVER lines -> "91% (5 hours), 90% (7 days)"
  printf '%s\n' "$1" | awk 'NF { n = ($1 == "five_hour") ? "5 hours" : ($1 == "seven_day") ? "7 days" : $1
    printf "%s%s%% (%s)", (k++ ? ", " : ""), $2, n }'
}
usage_reset() {  # USAGE_OVER lines -> the latest resetsAt
  printf '%s\n' "$1" | awk 'NF && $3 > m { m = $3 } END { if (m) print m }'
}

# Stop a process and everything under it (TERM, then KILL after 15 s), the way stop.sh does.
# A zombie counts as gone: claude is our child, so it stays one until run_claude waits for it.
kids() { local p; for p in $(pgrep -P "$1"); do kids "$p"; echo "$p"; done; }
is_alive() { local s; s=$(ps -o stat= -p "$1" 2>/dev/null); [ -n "$s" ] && [ "${s#Z}" = "$s" ]; }
kill_tree() {  # pid
  local procs p alive=""
  procs="$1 $(kids "$1")"
  kill $procs 2>/dev/null
  for _ in $(seq 1 15); do
    alive=""; for p in $procs; do is_alive "$p" && alive="$alive $p"; done
    [ -z "$alive" ] && break
    sleep 1
  done
  [ -n "$alive" ] && kill -9 $alive 2>/dev/null
}

# run_claude DIR LOGFILE ARGS... -> claude's exit code.
# Watchdog: once the session has written its final STATUS line, give it 2 minutes to
# exit; if something still keeps it alive (a pending wakeup, a hung helper), stop it
# and count the run as finished.
# Usage: when this run's log shows the 5-hour or the 7-day window at its stop (STOP_AT_5H, STOP_AT_7D) or more and the session
# hasn't written its final STATUS yet, stop claude and set USAGE_STOP=1 (run_task then compacts).
# USAGE_OVER = the windows at their stop or more (usage_over), also when the session finished on its own.
# NO_USAGE_WATCH=1 (the /compact runs) skips all of this.
run_claude() {
  local dir="$1" logf="$2" cpid done_at="" from=0 rc=""; shift 2
  USAGE_STOP=""; USAGE_OVER=""
  [ -f "$logf" ] && from=$(wc -l < "$logf" | tr -d ' ')   # only this run's lines count
  ( cd "$dir" && exec "$CLAUDE" "$@" ) >> "$logf" 2>> "$logf.err" < /dev/null &
  cpid=$!
  while kill -0 "$cpid" 2>/dev/null; do
    sleep "$POLL"
    if [ -z "$done_at" ]; then
      last_result "$logf" | jq -r '.result // empty' 2>/dev/null | grep -qE '^STATUS: (DONE|QUESTIONS|FAILED)' && done_at=$(date +%s)
    elif [ $(( $(date +%s) - done_at )) -ge 120 ]; then
      log "claude still running 2 min after its final STATUS - stopping it"
      kill "$cpid" 2>/dev/null; wait "$cpid" 2>/dev/null; rc=0; break
    fi
    if [ "$NO_USAGE_WATCH" != 1 ] && [ -z "$done_at" ] && kill -0 "$cpid" 2>/dev/null \
       && [ -n "$(usage_over "$logf" "$from")" ]; then
      USAGE_STOP=1; kill_tree "$cpid"; wait "$cpid" 2>/dev/null; rc=0; break
    fi
  done
  [ -n "$rc" ] || { wait "$cpid"; rc=$?; }
  [ "$NO_USAGE_WATCH" = 1 ] || USAGE_OVER=$(usage_over "$logf" "$from")
  return "$rc"
}

# Context size (tokens) where the task's newest log left off: the last turn's input,
# or the size right after a compact if that came last. Empty when unknown.
# "<synthetic>" messages are skipped: Claude Code writes them itself (the usage limit notice) with 0 tokens.
last_context() {  # task-name
  local l; l=$(ls -t "$LOGS"/*-"$1".jsonl 2>/dev/null | head -1)
  [ -n "$l" ] || return 0
  jq -r 'if .type=="assistant" and .message.usage and .message.model != "<synthetic>" then
           (.message.usage.input_tokens // 0) + (.message.usage.cache_read_input_tokens // 0)
             + (.message.usage.cache_creation_input_tokens // 0)
         elif .type=="system" and .subtype=="compact_boundary" then (.compact_metadata.post_tokens // empty)
         else empty end' "$l" 2>/dev/null | tail -1
}

# The model for a task without its own model: line: "model" in myTasks/agent/schedule.json (one setting for
# every project: the app's Order screen, `node src/main.ts set-model`). Sets SCHED_MODEL to a plain model name
# (letters, digits, - . [ ], up to 60), or to nothing = no --model (Claude Code's default). A missing file, no key, null or
# "default": nothing. A file that isn't JSON, or a value that isn't a plain name: nothing, and one log line.
schedule_model() {
  local v re='^"[][A-Za-z0-9.-]{1,60}"$'   # jq -c's text of the value: a JSON string of plain-name characters only
  SCHED_MODEL=""
  [ -f "$SCHEDULE" ] || return 0
  if ! v=$(jq -c '.model' "$SCHEDULE" 2>/dev/null); then
    log "model: $SCHEDULE is not valid JSON, so no model from it (Claude Code's default)"; return 0
  fi
  { [ "$v" = null ] || [ "$(printf '%s' "$v" | tr 'A-Z' 'a-z')" = '"default"' ]; } && return 0
  if [[ $v =~ $re ]]; then v="${v#\"}"; SCHED_MODEL="${v%\"}"; return 0; fi
  log "model: \"model\" in $SCHEDULE is not a model name ($(printf '%s' "$v" | tr '\n' ' ' | cut -c1-80)), so none (Claude Code's default)"
}

# run_task FILE HOW    HOW: new | answers | continue
# Returns 2 when the run must stop: usage limit hit (task stays in inprogress/) or not logged in.
run_task() {
  local f="$1" how="$2" name ts dir mode model model_from session logf prompt res text status sid cost secs rc ctx along
  name=$(basename "$f"); name="${name%.*}"; ts=$(date +%Y%m%d-%H%M%S)
  logf="$LOGS/$ts-$name.jsonl"

  dir=$(fm_get "$f" dir); dir="${dir/#\~/$HOME}"; [ -n "$dir" ] || dir="$DEFAULT_DIR"
  mode=$(fm_get "$f" mode); case "$mode" in auto|acceptEdits|plan) ;; *) mode=auto ;; esac
  # The task's own model: wins; else the setting, read once here and used for every claude call of this run.
  model=$(fm_get "$f" model); model_from="the task"
  [ -n "$model" ] || { schedule_model; model="$SCHED_MODEL"; model_from="schedule.json"; }
  session=$(fm_get "$f" session)

  if [ ! -d "$dir" ]; then
    printf '\n## Run %s · FAILED\nWorking directory does not exist: %s\n' "$(date '+%Y-%m-%d %H:%M')" "$dir" >> "$f"
    move_to "$f" "$FAILED" >/dev/null; log "bad dir for $name: $dir"; return 0
  fi

  # ScheduleWakeup/CronCreate keep a -p session alive after its final answer (the run hangs).
  local args=(-p --output-format stream-json --verbose
              --permission-mode "$mode" --permission-prompts none
              --disallowedTools "ScheduleWakeup,CronCreate"
              --append-system-prompt "$PROTOCOL" -n "task: $name")
  [ -n "$model" ] && args+=(--model "$model")
  echo "$logf" > "$TASKS/.current"
  fm_set "$f" state running

  local sess=()
  if [ -n "$session" ] && [ "$how" = continue ]; then
    # Interrupted session: shrink its context first (only when it is big), then continue it.
    # After a compact the session re-reads files it needs, so compacting a small context wastes usage.
    ctx=$(last_context "$name")
    if [ "${ctx:-$COMPACT_OVER}" -ge "$COMPACT_OVER" ]; then
      log "compact $name ($session, context ${ctx:-unknown} tokens)"
      NO_USAGE_WATCH=1; run_claude "$dir" "$logf" "${args[@]}" --resume "$session" "/compact"
      rc=$?; NO_USAGE_WATCH=""; res=$(last_result "$logf")
      handle_interrupt "$f" "$how" "$res" $rc "$logf" && return 2
      sid=$(echo "$res" | jq -r '.session_id // empty' 2>/dev/null); [ -n "$sid" ] && session="$sid"
    else
      log "no compact for $name: context only $ctx tokens (limit $COMPACT_OVER)"
    fi
    sess=(--resume "$session")
    prompt="You were stopped before finishing (usage limit or the runner stopped). Continue the task from where you stopped. Current task file $f:

$(cat "$f")"
  elif [ -n "$session" ]; then
    sess=(--resume "$session")
    prompt="The task file was moved back to todo/ - answers or a follow-up are usually at the end. Current task file $f:

$(cat "$f")

Continue the task."
  else
    session=$(uuidgen | tr 'A-Z' 'a-z')
    fm_set "$f" session "$session"
    sess=(--session-id "$session")
    prompt="Task file $f:

$(cat "$f")"
  fi

  # alongside (task 30): dispatch.sh doesn't count this run toward atOnce, and no chain goes on after it
  along=""; [ "$(fm_get "$f" alongside)" = true ] && { along=1; echo "$name" > "$LOCK/alongside"; }
  log "start $name ($how, ${along:+alongside, }dir=$dir, mode=$mode, model=$([ -n "$model" ] && echo "$model from $model_from" || echo default))"
  run_claude "$dir" "$logf" "${args[@]}" "${sess[@]}" "$prompt"
  rc=$?; res=$(last_result "$logf")

  # Usage at its stop or more: no new task (in any project) until that window resets.
  local over="$USAGE_OVER" until msg pct
  if [ -n "$over" ]; then
    until=$(usage_reset "$over"); [ -n "$until" ] || until=$(( $(date +%s) + 3600 ))   # no reset time: wait an hour
    set_limit_until "$until"
    pct=$(usage_stop_pct "$over")
    [ -n "$USAGE_STOP" ] || log "usage $(usage_text "$over") - no new task until $(date -r "$until" '+%Y-%m-%d %H:%M')"
  fi
  if [ -n "$USAGE_STOP" ]; then
    # Stopped by the watchdog: /compact now, while the cache is still warm (cheaper than after the
    # reset), then the task waits in inprogress/ for the reset.
    sid=$(jq -rR 'fromjson? | .session_id // empty' "$logf" 2>/dev/null | tail -1); [ -n "$sid" ] && session="$sid"
    fm_set "$f" session "$session"
    log "usage $(usage_text "$over") - stopped $name, compact ($session)"
    NO_USAGE_WATCH=1; run_claude "$dir" "$logf" "${args[@]}" --resume "$session" "/compact"
    rc=$?; NO_USAGE_WATCH=""; res=$(last_result "$logf")
    handle_interrupt "$f" "$how" "$res" $rc "$logf" && return 2   # e.g. the compact hit the limit: paused as usual
    if run_failed "$res" $rc; then
      msg="compact failed"
      text="The runner stopped the session at $pct% usage. The /compact failed, so the next run compacts first."
    else
      msg=compacted
      sid=$(echo "$res" | jq -r '.session_id // empty' 2>/dev/null); [ -n "$sid" ] && fm_set "$f" session "$sid"
      text="The runner stopped the session at $pct% usage and compacted it."
    fi
    fm_set "$f" state paused
    printf '\n## Paused %s · usage limit %s%% (resets %s) · %s\n%s The next run continues this session after the reset.\n' \
      "$(date '+%Y-%m-%d %H:%M')" "$pct" "$(when "$until")" "$(usage_text "$over")" "$text" >> "$f"
    log "usage $(usage_text "$over") - stopped $name, $msg, waits until $(date -r "$until" '+%Y-%m-%d %H:%M')"
    notify "Claude task paused" "Usage $(usage_text "$over") - continues after $(when "$until")"
    return 2
  fi

  handle_interrupt "$f" "$how" "$res" $rc "$logf" && return 2

  sid=$(echo "$res" | jq -r '.session_id // empty' 2>/dev/null); [ -n "$sid" ] || sid="$session"
  cost=$(echo "$res" | jq -r '.total_cost_usd // empty | . * 100 | round / 100' 2>/dev/null)
  secs=$(echo "$res" | jq -r '.duration_ms // 0 | ./1000 | floor' 2>/dev/null)
  text=$(echo "$res" | jq -r '.result // empty' 2>/dev/null)

  status=$(printf '%s\n' "$text" | grep -Eo 'STATUS: (DONE|QUESTIONS|FAILED)' | tail -1 | cut -d' ' -f2)
  if run_failed "$res" $rc; then status=FAILED; elif [ -z "$status" ]; then status=DONE; fi
  [ -n "$text" ] || text="(no result text - see the log, exit code $rc)"

  fm_set "$f" session "$sid"
  fm_set "$f" dir "$dir"
  fm_set "$f" state "$(echo "$status" | tr 'A-Z' 'a-z')"
  {
    printf '\n## Run %s · %s\n' "$(date '+%Y-%m-%d %H:%M')" "$status"
    printf -- '- session: `%s` → VS Code Past Conversations ("task: %s") or `cd %s && claude --resume %s`\n' "$sid" "$name" "$dir" "$sid"
    printf -- '- log: `tasks/watch.sh %s`\n' "$(basename "$logf")"
    printf -- '- time: %ss%s\n\n' "$secs" "${cost:+ · cost: \$$cost}"
    printf '%s\n' "$text"
    [ "$status" = QUESTIONS ] && printf '\n## Your answers\n<!-- Write answers here, then move this file back to todo/. The same session continues. -->\n\n'
  } >> "$f"

  case "$status" in
    DONE)      dest=$(move_to "$f" "$DONE") ;;
    QUESTIONS) dest=$(move_to "$f" "$QUEST") ;;
    *)         dest=$(move_to "$f" "$FAILED") ;;
  esac
  log "end $name -> $status ($dest)${along:+ · alongside, no chain after it}"
  notify "Claude task: $status" "$name"
  return 0
}

is_alongside() { [ "$(fm_get "$1" alongside)" = true ]; }

# --alongside: only a task with `alongside: true`, never another one (the project may be off: build nothing else).
# Its unfinished session in inprogress/ first, then the lowest number in todo/ (files without a number after them).
if [ $ALONGSIDE = 1 ]; then
  for f in "$INPROG"/*; do
    [ -f "$f" ] && is_alongside "$f" && [ -n "$(fm_get "$f" session)" ] || continue
    can_start || exit 0
    run_task "$f" continue
    exit 0
  done
  next=$(ls "$TODO" 2>/dev/null | grep -E '\.(md|txt)$' | while IFS= read -r x; do is_alongside "$TODO/$x" && printf '%s\n' "$x"; done \
      | awk '{ if (match($0, /^[0-9]+-/)) printf "0\t%d\t%s\n", substr($0, 1, RLENGTH - 1), $0; else printf "1\t0\t%s\n", $0 }' \
      | sort -t "$(printf '\t')" -k1,1n -k2,2n -k3 | head -1 | cut -f3-)
  [ -n "$next" ] || { log "--alongside: no alongside task in todo/ or inprogress/, nothing to do"; exit 0; }
  can_start || exit 0
  f=$(move_to "$TODO/$next" "$INPROG")
  if [ -n "$(fm_get "$f" session)" ]; then how=answers; else how=new; fi
  run_task "$f" "$how"   # that one task only
  exit 0
fi

# 1. Continue unfinished sessions first.
for f in "$INPROG"/*; do
  [ -f "$f" ] || continue
  if [ -z "$(fm_get "$f" session)" ]; then move_to "$f" "$TODO" >/dev/null; continue; fi
  can_start || exit 0
  run_task "$f" continue
  exit 0   # one task per run
done

# 2. Otherwise one new task (or an answered/follow-up one): the lowest number first ("NN-name.md":
#    03 before 04, 99 before 100), so editing or answering a task doesn't change its place.
#    Files without a number come after all numbered ones, oldest first.
next_todo() {
  local n
  n=$(ls "$TODO" 2>/dev/null | grep -E '^[0-9]+-.*\.(md|txt)$' \
      | awk '{ match($0, /^[0-9]+/); printf "%d\t%s\n", substr($0, 1, RLENGTH), $0 }' \
      | sort -t "$(printf '\t')" -k1,1n -k2 | head -1 | cut -f2-)
  [ -n "$n" ] || n=$(ls -tr "$TODO" 2>/dev/null | grep -E '\.(md|txt)$' | head -1)
  printf '%s\n' "$n"
}
next=$(next_todo)
[ -n "$next" ] || exit 0
can_start || exit 0
f=$(move_to "$TODO/$next" "$INPROG")
if [ -n "$(fm_get "$f" session)" ]; then how=answers; else how=new; fi
run_task "$f" "$how"   # one task per run
