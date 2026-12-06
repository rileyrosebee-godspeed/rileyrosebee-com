#!/bin/bash
# Lighthouse accessibility and best practices, demo role, both themes, mobile and desktop. Usage: DEMO_PASSWORD=... tests/lighthouse.sh <base>
B=$1; GATE=${GATE_DIR:-$HOME/rileyrosebee.com/private/gate}
CHROME=$(ls ~/Library/Caches/ms-playwright/chromium-*/chrome-mac-arm64/*/Contents/MacOS/* | head -1)
TOK=$(curl -s -i -X POST $B/api/login -H "Content-Type: application/json" -H "Origin: $B" -d "{\"password\":\"$DEMO_PASSWORD\"}" | grep -i set-cookie | sed 's/.*rr_goals=\([^;]*\);.*/\1/')
cd "$GATE"
for th in dark light; do for form in mobile desktop; do
  FL=""; [ $form = desktop ] && FL="--preset=desktop"
  CHROME_PATH="$CHROME" npx lighthouse "$B/goals/?theme=$th" --only-categories=accessibility,best-practices $FL --chrome-flags="--headless=new --no-sandbox" --extra-headers="{\"Cookie\":\"rr_goals=$TOK\"}" --output=json --output-path=lh-$th-$form.json --quiet >/dev/null 2>&1
  python3 - <<P
import json
d=json.load(open("lh-$th-$form.json")); print("$th $form", {k:v["score"] for k,v in d["categories"].items()})
for k,a in d["audits"].items():
    if a["score"] is not None and a["score"]<1 and a.get("scoreDisplayMode")=="binary": print("  fail:",k,[ (i.get("node") or {}).get("snippet","")[:90] for i in (a.get("details") or {}).get("items",[])][:3])
P
done; done
