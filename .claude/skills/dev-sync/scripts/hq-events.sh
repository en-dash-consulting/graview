#!/bin/bash
# Listens to Graview HQ's event stream (feature:f-agent-event-stream) and prints one line
# per event worth reading: anything a person did, and a message whose text or subject names HQ_WORD (default framework).
# Lease churn is dropped. Reconnects with its cursor, so nothing is missed or told twice.
# The token is a Graview personal token kept in the keychain (service graview-hq-events);
# it is never printed.
set -u
APP="${HQ_APP:-app_kf5eydr9z58jzf}"
STATE="${HQ_EVENTS_STATE:-$HOME/.cache/graview-hq/hq-events-${HQ_WORD:-framework}.cursor}"
mkdir -p "$(dirname "$STATE")"
while true; do
  TOKEN=$(security find-generic-password -s graview-hq-events -w 2>/dev/null) || {
    echo "hq-events: no token in the keychain (service graview-hq-events)"; exit 2; }
  after=$(cat "$STATE" 2>/dev/null || true)
  url="${HQ_EVENTS_URL:-https://endash.graview.app/a/graview-roadmap/mcp/events}?app=$APP"
  [ -n "$after" ] && url="$url&after=$after"
  ev=""; data=""
  # The header goes in through a here-string so the token never appears in ps.
  curl -sN --max-time 900 -K - "$url" <<<"header = \"Authorization: Bearer $TOKEN\"" |
  while IFS= read -r line; do
    line="${line%$'\r'}"
    case "$line" in
      event:*) ev="${line#event: }" ;;
      data:*) data="${line#data: }" ;;
      id:*) printf '%s' "${line#id: }" > "$STATE" ;;
      "")
        case "$ev" in
          paused|gap) echo "hq-events: $ev $data" ;;
          closing|ready|"") ;;
          *) printf '%s' "$data" | jq -c --unbuffered --arg w "${HQ_WORD:-framework}" '
               select((.record.kind // "") != "lease")
               | select(((.by // "") | test("Claude|Cursor|Codex"; "i") | not)
                        or (((.message.body // "") + " " + (.message.about // "")) | test($w; "i")))
               | {type, at, id: .record.id, kind: .record.kind, by, act, changed,
                  about: (.message.about // null),
                  body: ((.message.body // "") | .[0:200])}' 2>/dev/null ;;
        esac
        ev=""; data="" ;;
    esac
  done
  sleep 2
done
