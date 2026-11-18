#!/usr/bin/env bash
# test-learning.sh — the Learning Loop, end to end and offline.
#
# The loop has two halves that fail in different ways. Capture has to tell a
# person's words from the harness's: a transcript is mostly tool results and
# injected reminders, and a capture that stages those is worse than one that
# stages nothing. Promotion has to write a rule and refuse to write anywhere
# else, which is the boundary the whole loop is built around.
#
# Both halves are exercised here against a fixture transcript, so the answers
# are the script's and not a model's.
#
#   bash plugins/pungitore-learning/scripts/test-learning.sh
set -uo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
CAPTURE="$HERE/capture.js"
STAGING="$HERE/staging.js"

WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT

DATA="$WORK/data"
PROJECT="$WORK/project"
mkdir -p "$DATA" "$PROJECT"
export CLAUDE_PLUGIN_DATA="$DATA"

# The Staging Area is found by scanning the plugin data directories, so this
# suite runs against a home of its own: a candidate left in the real one would
# make an id ambiguous here, and the failure would look like a bug in the
# script rather than in the fixture.
export HOME="$WORK/home"
mkdir -p "$HOME"

passed=0
failed=0
ok()  { passed=$((passed + 1)); printf '  ok   %s\n' "$1"; }
bad() { failed=$((failed + 1)); printf '  FAIL %s\n' "$1"; [ -n "${2:-}" ] && printf '        %s\n' "$2"; }
check() { if [ "$2" = "$3" ]; then ok "$1"; else bad "$1" "expected [$3], got [$2]"; fi; }

# --- the fixture transcript -------------------------------------------------

TRANSCRIPT="$WORK/transcript.jsonl"
python3 -I - "$TRANSCRIPT" <<'PY'
import json, sys

path = sys.argv[1]
rows = [
    # A person speaking.
    {"type": "user", "origin": {"kind": "human"}, "turnOrigin": "human",
     "timestamp": "2026-11-17T02:02:25.641Z",
     "message": {"role": "user", "content": "ask the questions in the interactive way so I can select them with my keyboard"}},
    # The harness speaking: a skill body, not the person.
    {"type": "user", "isMeta": True, "timestamp": "2026-11-17T02:02:25.900Z",
     "message": {"role": "user", "content": [{"type": "text", "text": "Base directory for this skill: /x\n\nCall the Skill tool twice."}]}},
    # A tool result: the conversation, not the person.
    {"type": "user", "toolUseResult": {"stdout": "ok"}, "timestamp": "2026-11-17T02:02:26.000Z",
     "message": {"role": "user", "content": [{"type": "tool_result", "content": "ok"}]}},
    # A command invocation with a path as its argument.
    {"type": "user", "origin": {"kind": "human"}, "timestamp": "2026-11-17T02:02:26.500Z",
     "message": {"role": "user", "content": "<command-message>grill</command-message>\n<command-name>/grill</command-name>\n<command-args>/home/u/book.epub</command-args>"}},
    # A compaction summary: injected, and long.
    {"type": "user", "timestamp": "2026-11-17T02:02:27.000Z",
     "message": {"role": "user", "content": "This session is being continued from a previous conversation that ran out of context.\nSummary:\n1. **Primary Request**: " + "x" * 400}},
    # An acknowledgement: not a statement.
    {"type": "user", "origin": {"kind": "human"}, "timestamp": "2026-11-17T02:02:27.500Z",
     "message": {"role": "user", "content": "ok"}},
    # A second person speaking, and a repeat of the first.
    {"type": "user", "origin": {"kind": "human"}, "timestamp": "2026-11-17T02:02:28.000Z",
     "message": {"role": "user", "content": "always run the typecheck before reporting done"}},
    {"type": "user", "origin": {"kind": "human"}, "timestamp": "2026-11-17T02:02:29.000Z",
     "message": {"role": "user", "content": "ask the questions in the interactive way so I can select them with my keyboard"}},
    # An assistant turn: not the person's words either.
    {"type": "assistant", "timestamp": "2026-11-17T02:02:30.000Z",
     "message": {"role": "assistant", "content": [{"type": "text", "text": "Understood, I will ask questions as choices."}]}},
    # A sidechain: a sub-agent's conversation.
    {"type": "user", "isSidechain": True, "origin": {"kind": "human"}, "timestamp": "2026-11-17T02:02:31.000Z",
     "message": {"role": "user", "content": "this is a subagent instruction that should not be staged"}},
    # A prompt submitted through the command line: a person at a terminal.
    {"type": "user", "origin": None, "turnOrigin": "sdk", "timestamp": "2026-11-17T02:02:32.000Z",
     "message": {"role": "user", "content": "always use bun instead of npm"}},
    # A slash command, rendered with the tags in the other order.
    {"type": "user", "origin": None, "turnOrigin": "sdk", "timestamp": "2026-11-17T02:02:33.000Z",
     "message": {"role": "user", "content": "<command-name>/commit</command-name>\n<command-message>commit</command-message>\n<command-args>with a message worth keeping</command-args>"}},
    # A slash command with no arguments: nothing to keep.
    {"type": "user", "origin": None, "turnOrigin": "sdk", "timestamp": "2026-11-17T02:02:34.000Z",
     "message": {"role": "user", "content": "<command-name>/compact</command-name>\n<command-message>compact</command-message>\n<command-args></command-args>"}},
    # The harness speaking in plain sentences.
    {"type": "user", "isSidechain": False, "timestamp": "2026-11-17T02:02:35.000Z",
     "message": {"role": "user", "content": "[Request interrupted by user]"}},
    {"type": "user", "isSidechain": False, "timestamp": "2026-11-17T02:02:36.000Z",
     "message": {"role": "user", "content": "Base directory for this skill: /tmp/skills/dataviz\n\n# Data Visualization"}},
    {"type": "user", "isSidechain": False, "timestamp": "2026-11-17T02:02:37.000Z",
     "message": {"role": "user", "content": "[Image: original 1400x2600, displayed at 1077x2000.]"}},
]
with open(path, "w") as fh:
    for row in rows:
        fh.write(json.dumps(row) + "\n")
    # A line that is not JSON at all: it must not stop the run.
    fh.write("{not json\n")
PY

payload() {
  printf '{"session_id":"%s","transcript_path":"%s","cwd":"%s","hook_event_name":"SessionEnd","reason":"other"}' \
    "$1" "$TRANSCRIPT" "$PROJECT"
}

echo "capture"
out="$(payload sess-1 | node "$CAPTURE" 2>&1)"
check "the capture says what it staged" "$(printf '%s' "$out" | grep -c 'staged 4 statement')" "1"

STAGED="$DATA/staging/sess-1.md"
if [ -f "$STAGED" ]; then ok "a staging file was written"; else bad "a staging file was written" "$STAGED"; fi

text="$(cat "$STAGED" 2>/dev/null)"
for needle in \
  "ask the questions in the interactive way so I can select them with my keyboard" \
  "always run the typecheck before reporting done" \
  "(sdk) always use bun instead of npm" \
  "(command) with a message worth keeping"
do
  if printf '%s' "$text" | grep -qF "$needle"; then ok "staged: ${needle:0:40}…"; else bad "staged: ${needle:0:40}…" "not in the staging file"; fi
done

for needle in \
  "Call the Skill tool twice" \
  "tool_result" \
  "grill" \
  "This session is being continued" \
  "this is a subagent instruction" \
  "I will ask questions as choices" \
  "Request interrupted by user" \
  "Base directory for this skill" \
  "original 1400x2600" \
  "<command-name>"
do
  if printf '%s' "$text" | grep -qF "$needle"; then bad "not staged: ${needle:0:40}…" "it is in the staging file"; else ok "not staged: ${needle:0:40}…"; fi
done

count="$(printf '%s' "$text" | grep -c '^### C')"
check "four candidates" "$count" "4"
if printf '%s' "$text" | grep -q '^### C[0-9]* .* — ok$'; then bad "the acknowledgement was not staged" "it is there"; else ok "the acknowledgement was not staged"; fi

echo "the published count"
# The Staging Area publishes how many candidates are waiting, so that another
# plugin can ask "is there anything to promote?" without reading the format of
# a candidate block. The count is a fact; the block is an accident of layout.
pending="$(sed -n 's/.*pending \([0-9]*\) -->.*/\1/p' "$STAGED")"
check "the capture publishes how many are waiting" "$pending" "4"

echo "the core reads the published count"
# The Orientation Commands trigger the promotion from a fact, and that fact
# comes from the core's state script. This is the seam between the two
# plugins, so it is tested from both sides.
CORE_STATE="$HERE/../../pungitore-core/scripts/workflow-state.sh"
if [ -f "$CORE_STATE" ]; then
  FIXHOME="$WORK/home-core"
  FIXSTAGE="$FIXHOME/.claude/plugins/data/pungitore-learning-pungitore/staging"
  mkdir -p "$FIXSTAGE"
  cp "$STAGED" "$FIXSTAGE/sess-1.md"
  out="$(cd "$PROJECT" && HOME="$FIXHOME" bash "$CORE_STATE" 2>/dev/null | grep '^STAGED:')"
  check "the state script reports the staged candidates" "$out" "STAGED: pending=4"
  sed -i 's/pending 4/pending 0/' "$FIXSTAGE/sess-1.md"
  out="$(cd "$PROJECT" && HOME="$FIXHOME" bash "$CORE_STATE" 2>/dev/null | grep '^STAGED:')"
  check "the state script reports nothing when nothing waits" "$out" "STAGED: pending=0"
else
  bad "the core's state script is there" "not found at $CORE_STATE"
fi

echo "a session with nothing to say"
empty="$WORK/empty.jsonl"
printf '{"type":"user","origin":{"kind":"human"},"timestamp":"t","message":{"role":"user","content":"ok"}}\n' > "$empty"
printf '{"session_id":"sess-empty","transcript_path":"%s","cwd":"%s"}' "$empty" "$PROJECT" | node "$CAPTURE" >/dev/null 2>&1
if [ -f "$DATA/staging/sess-empty.md" ]; then bad "no staging file for an empty session" "there is one"; else ok "no staging file for an empty session"; fi

echo "a transcript that is not there"
printf '{"session_id":"sess-gone","transcript_path":"/no/such/file.jsonl","cwd":"%s"}' "$PROJECT" | node "$CAPTURE" >/dev/null 2>&1
check "a missing transcript is not a crash" "$?" "0"

echo "list"
out="$(node "$STAGING" list 2>&1)"
if printf '%s' "$out" | grep -q "C1"; then ok "the listing shows the candidates"; else bad "the listing shows the candidates" "$out"; fi
if printf '%s' "$out" | grep -q "does not exist\|no rules"; then ok "the listing shows where the rules live"; else bad "the listing shows where the rules live" "$out"; fi

echo "promote"
printf '# Interactive questions\n\nAsk each question as a numbered choice.\n' > "$WORK/rule.md"
out="$(node "$STAGING" promote --id C1 --scope project --slug interactive-questions --project "$PROJECT" --as rule --from "$WORK/rule.md" 2>&1)"
check "the promotion says where it went" "$(printf '%s' "$out" | grep -c 'promoted C1')" "1"
if [ -f "$PROJECT/.claude/rules/interactive-questions.md" ]; then ok "the rule file was written"; else bad "the rule file was written" "$PROJECT/.claude/rules/interactive-questions.md"; fi
if grep -q "numbered choice" "$PROJECT/.claude/rules/interactive-questions.md" 2>/dev/null; then ok "the rule holds the text"; else bad "the rule holds the text"; fi
if grep -q "promoted: project/rule/interactive-questions" "$STAGED"; then ok "the candidate is marked promoted"; else bad "the candidate is marked promoted"; fi
pending="$(sed -n 's/.*pending \([0-9]*\) -->.*/\1/p' "$STAGED")"
check "the published count follows the candidates" "$pending" "3"

echo "the boundaries"
out="$(node "$STAGING" promote --id C2 --scope home --slug x --project "$PROJECT" --as rule --from "$WORK/rule.md" 2>&1)"
check "a scope outside the two is refused" "$?" "1"
out="$(node "$STAGING" promote --id C2 --scope project --slug "../escape" --project "$PROJECT" --as rule --from "$WORK/rule.md" 2>&1)"
check "a slug that escapes is refused" "$?" "1"
if [ -f "$PROJECT/../escape.md" ]; then bad "nothing was written outside the rules directory" "it was"; rm -f "$PROJECT/../escape.md"; else ok "nothing was written outside the rules directory"; fi
out="$(node "$STAGING" promote --id C2 --scope project --slug interactive-questions --project "$PROJECT" --as rule --from "$WORK/rule.md" 2>&1)"
check "an existing rule is not overwritten silently" "$?" "1"
out="$(node "$STAGING" promote --id C1 --scope project --slug again --project "$PROJECT" --as rule --from "$WORK/rule.md" 2>&1)"
check "a candidate that is already promoted is not promoted twice" "$?" "1"

echo "dismiss"
out="$(node "$STAGING" dismiss --id C2 --reason "not durable" 2>&1)"
check "the dismissal is recorded" "$(printf '%s' "$out" | grep -c 'dismissed C2')" "1"
if grep -q "dismissed: not durable" "$STAGED"; then ok "the candidate is marked dismissed"; else bad "the candidate is marked dismissed"; fi
for id in C3 C4; do
  node "$STAGING" dismiss --id "$id" --reason "not a durable rule" >/dev/null 2>&1
done
if grep -q "dismissed: not a durable rule" "$STAGED"; then ok "the remaining candidates are dismissed"; else bad "the remaining candidates are dismissed"; fi

echo "the loop closes"
out="$(node "$STAGING" list 2>&1)"
if printf '%s' "$out" | grep -q "pending"; then bad "nothing is left pending" "$out"; else ok "nothing is left pending"; fi
pending="$(sed -n 's/.*pending \([0-9]*\) -->.*/\1/p' "$STAGED")"
check "the published count reaches zero when nothing waits" "$pending" "0"

echo "two sessions"
payload sess-2 | node "$CAPTURE" >/dev/null 2>&1
payload sess-3 | node "$CAPTURE" >/dev/null 2>&1
out="$(node "$STAGING" list 2>&1)"
if printf '%s' "$out" | grep -q "sess-1#C1"; then ok "the listing qualifies the candidate with its session"; else bad "the listing qualifies the candidate with its session" "$out"; fi
out="$(node "$STAGING" promote --id C1 --scope project --slug ambiguous --project "$PROJECT" --from "$WORK/rule.md" 2>&1)"
check "a bare id is refused when two sessions have one waiting" "$?" "1"
if printf '%s' "$out" | grep -q "ambiguous"; then ok "the refusal says why"; else bad "the refusal says why" "$out"; fi
out="$(node "$STAGING" promote --id "sess-2#C1" --scope project --slug qualified --project "$PROJECT" --as rule --from "$WORK/rule.md" 2>&1)"
check "the qualified id promotes the candidate it names" "$?" "0"
if [ -f "$PROJECT/.claude/rules/qualified.md" ]; then ok "the qualified rule was written"; else bad "the qualified rule was written"; fi

echo "a lesson becomes a skill"
# A skill is read when a task calls for it, so only its description is paid
# for in every session. The description says when to read the lesson, and it
# is short: sixty characters, the limit Hermes uses.
printf '# Nothing is sent on a click\n\nA click is a proposal, not an order.\n' > "$WORK/skill.md"
out="$(node "$STAGING" promote --id "sess-2#C2" --scope project --slug nothing-sent --project "$PROJECT" --as skill --description "Confirm before anything sends" --from "$WORK/skill.md" 2>&1)"
check "the promotion says where it went" "$(printf '%s' "$out" | grep -c 'promoted sess-2#C2')" "1"
SKILL="$PROJECT/.claude/skills/nothing-sent/SKILL.md"
if [ -f "$SKILL" ]; then ok "the skill file was written"; else bad "the skill file was written" "$SKILL"; fi
if grep -q "^name: nothing-sent" "$SKILL" 2>/dev/null; then ok "the skill names itself"; else bad "the skill names itself"; fi
if grep -q '^description: "Confirm before anything sends"' "$SKILL" 2>/dev/null; then ok "the skill carries its description"; else bad "the skill carries its description"; fi
if grep -q "^effort: low" "$SKILL" 2>/dev/null; then ok "the skill declares its effort"; else bad "the skill declares its effort"; fi
if grep -q "A click is a proposal" "$SKILL" 2>/dev/null; then ok "the skill holds the text"; else bad "the skill holds the text"; fi
if grep -q "promoted: project/skill/nothing-sent" "$DATA/staging/sess-2.md"; then ok "the candidate is marked promoted"; else bad "the candidate is marked promoted"; fi
if grep -q '"created_by": "pungitore"' "$PROJECT/.claude/skills/.usage.json" 2>/dev/null; then ok "the skill is recorded as learned"; else bad "the skill is recorded as learned"; fi

echo "a skill without a description"
out="$(node "$STAGING" promote --id "sess-2#C3" --scope project --slug no-description --project "$PROJECT" --as skill --from "$WORK/skill.md" 2>&1)"
check "a skill with no description is refused" "$?" "1"
if [ -d "$PROJECT/.claude/skills/no-description" ]; then bad "nothing was written without a description" "it was"; else ok "nothing was written without a description"; fi
out="$(node "$STAGING" promote --id "sess-2#C3" --scope project --slug long-description --project "$PROJECT" --as skill --description "This description is far longer than sixty characters are allowed" --from "$WORK/skill.md" 2>&1)"
check "a description over the limit is refused" "$?" "1"
if [ -d "$PROJECT/.claude/skills/long-description" ]; then bad "nothing was written with an overlong description" "it was"; else ok "nothing was written with an overlong description"; fi

echo "the Curator"
# The Curator is what keeps the learned library from growing without bound: it
# counts what each learned skill was used for, marks the ones that have not
# been used, and archives the ones that have been ignored for long enough.
CURATE="$HERE/curate.js"
TR="$WORK/transcripts"
mkdir -p "$TR"
cat > "$TR/one.jsonl" <<'JSON'
{"type":"assistant","timestamp":"2026-11-20T00:00:00.000Z","message":{"role":"assistant","content":[{"type":"tool_use","name":"Skill","input":{"skill":"nothing-sent"}}]}}
JSON
touch -d "2026-11-26 10:00:00" "$TR/one.jsonl"

out="$(node "$CURATE" list --scope project --project "$PROJECT" 2>&1)"
if printf '%s' "$out" | grep -q "nothing-sent"; then ok "the listing shows the learned skills"; else bad "the listing shows the learned skills" "$out"; fi

# A skill that was never used is judged from the day it was written, and it
# cannot be archived before it has had the grace period.
out="$(node "$CURATE" run --scope project --project "$PROJECT" --transcripts "$TR" --now 2026-11-25 2>&1)"
if printf '%s' "$out" | grep -q "nothing-sent: 1 uses"; then ok "the usage is counted from the transcripts"; else bad "the usage is counted from the transcripts" "$out"; fi
if grep -q '"use_count": 1' "$PROJECT/.claude/skills/.usage.json"; then ok "the record holds the count"; else bad "the record holds the count"; fi

out="$(node "$CURATE" run --scope project --project "$PROJECT" --transcripts "$TR" --now 2026-11-25 2>&1)"
if printf '%s' "$out" | grep -q "the next one is in"; then ok "the pass does not run twice in an interval"; else bad "the pass does not run twice in an interval" "$out"; fi

out="$(node "$CURATE" run --scope project --project "$PROJECT" --transcripts "$TR" --now 2026-12-05 2>&1)"
if printf '%s' "$out" | grep -q "nothing-sent: unused for 15 days, stale"; then ok "a skill nobody used is stale"; else bad "a skill nobody used is stale" "$out"; fi
if grep -q '"state": "stale"' "$PROJECT/.claude/skills/.usage.json"; then ok "the record says it is stale"; else bad "the record says it is stale"; fi
if [ -d "$PROJECT/.claude/skills/.archive/nothing-sent" ]; then bad "a stale skill is not archived yet" "it was"; else ok "a stale skill is not archived yet"; fi

out="$(node "$CURATE" run --scope project --project "$PROJECT" --transcripts "$TR" --now 2026-12-25 2>&1)"
if printf '%s' "$out" | grep -q "nothing-sent: unused for 35 days, archived"; then ok "a skill ignored for long enough is archived"; else bad "a skill ignored for long enough is archived" "$out"; fi
if [ -f "$PROJECT/.claude/skills/.archive/nothing-sent/SKILL.md" ]; then ok "the archived skill is on disk"; else bad "the archived skill is on disk"; fi
if [ -d "$PROJECT/.claude/skills/nothing-sent" ]; then bad "the archived skill left the library"; else ok "the archived skill left the library"; fi

out="$(node "$CURATE" restore --scope project --project "$PROJECT" nothing-sent 2>&1)"
check "an archived skill comes back" "$?" "0"
if [ -f "$PROJECT/.claude/skills/nothing-sent/SKILL.md" ]; then ok "the restored skill is on disk"; else bad "the restored skill is on disk"; fi

echo "a skill that was never used"
printf '# An unused lesson\n\nNobody has needed this yet.\n' > "$WORK/unused.md"
node "$STAGING" promote --id "sess-2#C4" --scope project --slug unused-lesson --project "$PROJECT" --as skill --description "A lesson nobody has needed yet" --from "$WORK/unused.md" >/dev/null 2>&1
# Three days after it was written: young enough that the grace period holds
# it, whatever the calendar says.
SOON="$(node -e "const s=require('$PROJECT/.claude/skills/.usage.json'); const t=Date.parse(s.skills['unused-lesson'].created_at); process.stdout.write(new Date(t + 3 * 86400000).toISOString())")"
out="$(node "$CURATE" run --scope project --project "$PROJECT" --transcripts "$TR" --now "$SOON" --interval-hours 0 2>&1)"
if printf '%s' "$out" | grep -q "unused-lesson: never used"; then ok "a skill nobody used is reported"; else bad "a skill nobody used is reported" "$out"; fi
if printf '%s' "$out" | grep -q "unused-lesson: never used.*kept"; then ok "a young skill nobody used is kept"; else bad "a young skill nobody used is kept" "$out"; fi

echo "the capture runs more than once"
# The capture runs at the end of every turn as well as at the end of the
# session, so it has to be safe to run again: a statement is staged once,
# and a candidate that promotion has already resolved is not handed back to
# the queue.
LATER="$WORK/transcript-later.jsonl"
cat "$TRANSCRIPT" > "$LATER"
python3 -I - "$LATER" <<'PY'
import json, sys
with open(sys.argv[1], "a") as fh:
    fh.write(json.dumps({
        "type": "user", "origin": {"kind": "human"}, "timestamp": "2026-11-17T02:10:00.000Z",
        "message": {"role": "user", "content": "the next action belongs in the panel, not in a menu"},
    }) + "\n")
PY

before="$(cat "$STAGED")"
out="$(printf '{"session_id":"sess-1","transcript_path":"%s","cwd":"%s"}' "$TRANSCRIPT" "$PROJECT" | node "$CAPTURE" 2>&1)"
check "a second capture with nothing new says so" "$(printf '%s' "$out" | grep -c 'nothing new to stage')" "1"
check "a second capture leaves the file alone" "$(cat "$STAGED")" "$before"
check "the resolved candidates are still resolved" "$(printf '%s' "$before" | grep -c 'promoted: project/rule/interactive-questions')" "1"

out="$(printf '{"session_id":"sess-1","transcript_path":"%s","cwd":"%s"}' "$LATER" "$PROJECT" | node "$CAPTURE" 2>&1)"
check "a later capture stages the new statement" "$(printf '%s' "$out" | grep -c 'staged 1 statement')" "1"
text="$(cat "$STAGED")"
if printf '%s' "$text" | grep -qF "the next action belongs in the panel, not in a menu"; then ok "the new statement is in the file"; else bad "the new statement is in the file"; fi
if printf '%s' "$text" | grep -q "promoted: project/rule/interactive-questions"; then ok "the promoted candidate was not handed back"; else bad "the promoted candidate was not handed back"; fi
check "one candidate waits" "$(sed -n 's/.*pending \([0-9]*\) -->.*/\1/p' "$STAGED")" "1"

echo "the scripts run on their own"
if [ -x "$STAGING" ] && "$STAGING" list >/dev/null 2>&1; then ok "staging.js runs when it is called directly"; else bad "staging.js runs when it is called directly"; fi

printf '\npassed: %d   failed: %d\n' "$passed" "$failed"
[ "$failed" -eq 0 ]
