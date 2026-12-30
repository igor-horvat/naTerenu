# SUMMARUM

All commands, copy-paste ready.

**Add a task** (file name = next number + short name, e.g. `07-my-task.md`)
```bash
n=$(ls ~/_mycode/naTerenu/tasks/{todo,inprogress,questions,done,failed} | grep -oE '^[0-9]+' | sort -n | tail -1); printf 'next number: %02d\n' $((10#${n:-0} + 1))
cp ~/_mycode/naTerenu/tasks/TEMPLATE.md ~/_mycode/naTerenu/tasks/todo/NN-my-task.md   # NN = next number, then edit it
```

**Move a draft to todo/** (a draft in `tbd/` has no number; this gives it the next one)
```bash
d=my-draft   # the draft's file name in tbd/, without .md
n=$(ls ~/_mycode/naTerenu/tasks/{todo,inprogress,questions,done,failed} | grep -oE '^[0-9]+' | sort -n | tail -1); nn=$(printf '%02d' $((10#${n:-0} + 1)))
mv ~/_mycode/naTerenu/tasks/tbd/$d.md ~/_mycode/naTerenu/tasks/todo/$nn-$d.md && perl -0pi -e "s/^# /# $nn · /m; s/^<!-- Spoken to Siri.*?-->\n\n?//m" ~/_mycode/naTerenu/tasks/todo/$nn-$d.md
```

**Run now (don't wait for the next cron run)**
```bash
bash ~/_mycode/naTerenu/tasks/runner.sh                     # in this terminal (closing it stops the run)
(nohup bash ~/_mycode/naTerenu/tasks/runner.sh >> ~/_mycode/naTerenu/tasks/logs/cron.log 2>&1 &)   # in background, safe to close VS Code (keep the brackets)
```

**Is it running? What did it do?**
```bash
cat ~/_mycode/naTerenu/tasks/.runner.lock/pid 2>/dev/null && echo running || echo "not running"
cat ~/_mycode/naTerenu/tasks/.current 2>/dev/null           # log of the task running now
tail -30 ~/_mycode/naTerenu/tasks/logs/cron.log             # runner history
ls ~/_mycode/naTerenu/tasks/{tbd,todo,inprogress,questions,done,failed}
cat ~/_mycode/naTerenu/tasks/.limit_until 2>/dev/null | xargs -I{} date -r {}   # usage limit resets at
```

**Watch a session**
```bash
~/_mycode/naTerenu/tasks/watch.sh                           # running task live (Ctrl+C to quit)
~/_mycode/naTerenu/tasks/watch.sh <date>-<name>.jsonl       # replay one run from logs/
```

**Stop / pause / resume**
```bash
~/_mycode/naTerenu/tasks/stop.sh                            # stop now; task stays in inprogress/, continues on the next run
~/_mycode/naTerenu/tasks/stop.sh --pause                    # stop now + no runs until PAUSED is deleted
rm ~/_mycode/naTerenu/tasks/PAUSED                          # resume the runs
rm ~/_mycode/naTerenu/tasks/.limit_until                    # forget the saved usage-limit time (try again sooner)
~/_mycode/myTasks/agent/bin/stopAll.sh                     # EVERY project: stop what runs now, compact it, start nothing anywhere
~/_mycode/myTasks/agent/bin/stopAll.sh --no-compact        # the same without the compact (quicker)
~/_mycode/myTasks/agent/bin/stopAll.sh --when-done         # start nothing anywhere; what runs now finishes its task first
~/_mycode/myTasks/agent/bin/stopAll.sh --at 18:00          # planned: from 18:00 start nothing anywhere (until resumeAll.sh)
~/_mycode/myTasks/agent/bin/stopAll.sh --at 'tomorrow 18:00' --until 09:00   # … until 09:00, then it all goes on by itself
~/_mycode/myTasks/agent/bin/stopAll.sh --cancel-at         # cancel the planned pause
~/_mycode/myTasks/agent/bin/resumeAll.sh                   # every project runs again (a project's own PAUSED stays)
```
`stopAll.sh` makes `myTasks/agent/PAUSED_ALL` first, then runs `stop.sh` in every project whose runner runs (the
tasks stay in `inprogress/`) and `/compact`s each stopped session while its cache is warm (a minute or two), so it
goes on small. While that file is there nothing starts, by cron, Run now or by hand.
`resumeAll.sh` removes only that file. Both take `--dry-run`. The app's Pause all asks the same three ways (Stop now
and compact, Stop now, When running tasks finish) and runs `stopAll.sh`; its Resume all is `resumeAll.sh`.
`stopAll.sh --at <when>` stops nothing: it only writes `myTasks/agent/PAUSE_AT` (one plan at a time, a new one replaces
it). From that time on nothing new starts, as with `PAUSED_ALL`, and what runs then finishes its task. `<when>`: `18:00`
(today, or tomorrow when it has passed), `tomorrow 18:00`, `2026-11-14 18:00`, at most 14 days ahead. `resumeAll.sh`
removes a plan that has started; one still to come stays until `--cancel-at`. The app: Pause all → From a date and time….

**Model for the next tasks** (every project at once)
```bash
claudemodel                                                # which model the next tasks start on (default = Claude Code's own)
claudemodel sonnet                                         # from the next task that starts: Sonnet (fable, opus, sonnet, haiku)
claudemodel default                                        # back to Claude Code's default
```
`claudemodel` (`~/_mycode/bin/claudemodel`) writes `"model"` into `myTasks/agent/schedule.json`, as the app's Project
order does (Model for the next tasks). It counts for every task that starts after it: a new one, one that continues
from `inprogress/` and one back from `questions/`. A running task keeps its model; a task with its own `model:` line
keeps that one. `--dry-run` only says what it would write.

**Answer questions / follow up**
```bash
# write answers under "## Your answers", then:
mv ~/_mycode/naTerenu/tasks/questions/my-task.md ~/_mycode/naTerenu/tasks/todo/
# or answer interactively: VS Code Past Conversations -> "task: my-task", or
cd ~/_mycode/naTerenu && claude --resume <session id from the task file>
```

**Retry a failed task**
```bash
mv ~/_mycode/naTerenu/tasks/failed/my-task.md ~/_mycode/naTerenu/tasks/todo/   # same session continues
# start fresh instead: delete the session: line in the file first
```

**Login token (for cron, about once a year)**
```bash
claude setup-token                                         # then save the token into ~/.claude-tasks-token
CLAUDE_CODE_OAUTH_TOKEN=$(cat ~/.claude-tasks-token) claude auth status   # which account it uses
```
(`claude` not on PATH? use `~/.vscode/extensions/anthropic.claude-code-*/resources/native-binary/claude`)

**Cron**
```bash
crontab -l | grep runner                                   # is the job installed (and at which minutes)
cat ~/_mycode/naTerenu/tasks/logs/cron.log | tail           # did it run
cd ~/_cron && bash installAllCrons.sh                      # re-install after editing ~/_cron/crontabs/claudeTasks
```

---

# Claude task queue

Put a task file in `todo/`. Every 30 minutes (at this project's minutes, see Cron) cron runs `runner.sh`, which runs an
unattended Claude Code session for **one** task per run.

```
tbd/         drafts (spoken to Siri): never run, no number yet -- see Drafts
todo/        drop new tasks here (.md or .txt)
inprogress/  running now, or paused by the usage limit (continued next run)
done/        finished — result appended at the bottom of the file
questions/   Claude needs you — questions appended at the bottom
failed/      error — see the log
logs/        full session log per run (.jsonl) + cron.log
```

## Order of each run (cron: every 30 min)

1. If the usage limit is still active (saved reset time in `.limit_until`), or the runs are paused
   (`PAUSED` here, or `myTasks/agent/PAUSED_ALL` for every project, or a planned pause in
   `myTasks/agent/PAUSE_AT` that has started) → do nothing.
2. **Continue first:** a task in `inprogress/` (paused by the limit, stopped, or killed)
   → `/compact` on its session, then "continue where you stopped". The compact is
   skipped when the session's context is under 200k tokens (`COMPACT_OVER` in
   `runner.sh`): after a compact it re-reads the files it needs, which costs usage again.
3. Otherwise the task in `todo/` with the **lowest number** (see "Task file").

**One task per run**, then the runner exits; the next task waits for the next cron run
(or start a run by hand). If the usage limit is hit, the task stays in `inprogress/`
and is continued in a later run. With the dispatcher (`myTasks/agent/dispatch.sh`), `"tasksPerRun"`
in its `schedule.json` can start the next task at once when one finishes with DONE: `2`, `3` … per
check, or `"continuous"` (at most 20 in a row). It stops after QUESTIONS or FAILED.

**Stop at 90% / 95% usage.** The runner watches the usage in the session log. When the 5-hour window
reaches 90% or the 7-day window 95% (`STOP_AT_5H`, `STOP_AT_7D` in `runner.sh`), it stops the session, runs
`/compact` in it right away (cheaper now than after the reset) and saves the reset time in
`.limit_until`: no project starts until then, and for the 7-day window that can be days. The task
stays in `inprogress/` with `## Paused <date> · usage limit 90% (resets …) · 91% (5 hours)` and is
continued after the reset. A session that has already written its final `STATUS:` line finishes
normally. To go on anyway: `rm ~/_mycode/naTerenu/tasks/.limit_until`.

## Task file

**File name: every task starts with the next number**, then a short name in lowercase with dashes,
e.g. `07-my-task.md`. Use two digits (`01`–`99`), and three after 99. The next number is the highest
number found in any column (`todo/`, `inprogress/`, `questions/`, `done/`, `failed/`) plus 1, because
finished tasks move out of `todo/`. The first command under "Add a task" prints it. Never reuse a
number. Put the same number in the title: `# 07 · My task`. Drafts in `tbd/` have no number and don't
count: a draft gets its number when it moves to `todo/`.

**The number sets the order.** The runner takes the lowest number in `todo/` first (`03` before `04`,
`99` before `100`), so a new task runs after the ones already waiting. A task that comes back from
`questions/`, or a waiting task you edit, keeps its place: `04` still runs before `05`. Files without
a number run after all numbered ones, oldest first.

Copy `TEMPLATE.md`. Everything in the header is optional:

```
---
dir: ~/_mycode/naTerenu     # where Claude works (default: naTerenu)
mode: auto                 # auto (safety-checked, default) | acceptEdits | plan
model: opus                # optional: fable | opus | sonnet | haiku
---
Describe the task here, the same way you would in chat.
```

The runner adds `session:` and `state:` to the header.

**Without a `model:` line** a task runs on the model for the next tasks: `"model"` in
`myTasks/agent/schedule.json`, one setting for every project (the app's Project order, or `claudemodel sonnet` in a
terminal). Without that either (no key, or `"default"`) it is Claude Code's default. The runner reads the setting
each time a task starts, also when one continues from `inprogress/` or comes back from `questions/`, so a change
counts from the next start; a running task keeps its model. A task's own `model:` line always wins. `cron.log`
says which: `start 05-x (new, …, model=sonnet from schedule.json)`, `model=opus from the task`, or `model=default`.

**`alongside: true`** is only for research tasks (the app's Research, or a New project with an idea; made from
`myTasks/agent/templates/research.md`, titled `# NN · research: …`). Don't add it by hand to other tasks. Such a task
starts at the next dispatcher check (`myTasks/agent/dispatch.sh`, every 10 minutes) even when the project order has
its `atOnce` reached, and even when this project is off or not in the order: `runner.sh --alongside` runs only that
task, never the `todo/` tasks after it, and no tasks-per-run chain follows it. It still waits for a usage limit,
Pause all, a planned pause, this queue's `PAUSED`, and a runner that is already running here. Claude researches the
idea (competitors, what the app can do) and writes `RESEARCH.md` and a first `PLAN.md`, or `RESEARCH-<topic>.md`
when the project has a plan already; no code. `cron.log` says `start 01-research-x (new, alongside, …)` and `end
01-research-x -> DONE (…) · alongside, no chain after it`.

**Idea tasks** (`# NN · idea: …`, made from `myTasks/agent/templates/idea.md`) are the same kind, only in the queue
`~/_mycode/_toResearch/tasks/`: an idea is researched there before it is a project, one at a time, and that queue is never
in the project order. Claude writes one document, `~/_mycode/_toResearch/<name>IDEA.md`. The header line **`document:
<name>IDEA.md`** says which document an idea task writes, or which one a research task started from. Leave it as it is.

## Drafts (`tbd/`)

A draft is a task that isn't ready to run: an idea spoken to Siri on the iPhone (the task app's
Shortcut, set up from its `SIRI.md`: Siri asks for the text, then for the project), one typed in the
task app's New task and kept with **Save as draft**, or one you put there by hand. The runner only takes tasks from `todo/` and `inprogress/`, and the dispatcher only
looks at those two, so a draft never starts a session.

A spoken draft is named after its words (`tbd/fix-the-login.md`), its `dir:` is this project, and a
comment says when it was spoken:

```
---
dir: ~/_mycode/naTerenu
mode: auto
---
# fix the login

<!-- Spoken to Siri on 2026-10-28 14:05. Write the task here, then move it to todo/. -->
```

Write the task under the title, then move it to `todo/`: **Move to todo** in the task app, or the
command under "Move a draft to todo/" at the top. Either way it gets the next number, in the file name
and in the title, and the Siri comment goes. A draft from the app's Save as draft has its title as typed,
the mode and model picked in New task in its header, and `<!-- Saved from the app on … -->` instead of
the Siri comment; it goes the same way. A draft you don't want: delete the file.

## Questions

Claude can't ask you anything mid-run. When it needs you, it stops and the file
moves to `questions/` with numbered questions. Two ways to answer:

1. Write the answers under `## Your answers` and move the file back to `todo/`.
   The next run continues the **same session** with your answers.
2. Open the session in Claude Code and answer there interactively
   (VS Code: Past Conversations, look for `task: <name>`; terminal:
   `cd <dir> && claude --resume <id>`).

Moving a file from `done/` back to `todo/` with a follow-up at the end works the same way.

## Watching

- `tasks/watch.sh` — follow the running task live (or replay the last one)
- `tasks/watch.sh <log name>` — replay any run
- `bash tasks/runner.sh` — run now instead of waiting for the hour
- `tail tasks/logs/cron.log` — what the runner did

## Safety defaults

- Mode `auto`: the same safety checks as auto mode in VS Code. Anything that would
  normally ask you for permission is denied; Claude carries on or asks in its result.
  `bypassPermissions` is not allowed.
- Claude is told not to commit, push, deploy, delete data or send anything off the
  machine unless the task says so.
- A session that is still running 2 minutes after its final `STATUS:` line is stopped and
  counted as finished (it can't schedule wakeups/cron, which used to keep it alive).
- Only one runner at a time, one task per run. If a task is still running at the next
  cron run, that run just exits ("already running").
- The usage never goes much past 90% of the 5 hours or 95% of the 7 days: the runner stops
  there and waits for the reset (see "Stop at 90% / 95% usage").

## Stopping, shutting down, no internet

- `tasks/stop.sh` — stop the running task now. It stays in `inprogress/` and the next
  run continues it (same session, after `/compact` if the context is big).
- `tasks/stop.sh --pause` — same, and no runs at all until you delete `tasks/PAUSED`.
- Shutting down without stop.sh is fine too: the task stays in `inprogress/` and is
  continued on the next run after the Mac is back on.
- No internet: the runner skips the run; a task that loses the connection mid-run
  stays in `inprogress/` (not failed) and is continued later.
- Cron runs missed while the Mac is off or asleep are not made up; the next cron run goes ahead.

## Login (needed for cron)

Cron can't read the macOS Keychain, so the normal login doesn't work there
("Not logged in"). The runner reads a long-lived token from `~/.claude-tasks-token`
(create it once with `claude setup-token`, valid about a year). Without it, a run
puts the task back in `todo/` and stops.

## Cron

Installed from `~/_cron/crontabs/claudeTasks` (re-install all: `cd ~/_cron && bash installAllCrons.sh`).

Each project has its own line in that file, with its own minutes (:01 and :31 for the first, :02 and
:32 for the next, and so on), so two queues never start in the same minute. A `#` in front means the
project is off: remove the `#` and re-install to switch it on. All projects share one Claude account
and one usage limit, so two queues running at the same time use it up about twice as fast.
