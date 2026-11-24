#!/usr/bin/env bash
# Guido phone test: build, install, launch, show the App Check debug token,
# then save the logs after you've tested.   Usage:  ./scripts/phone-test.sh
set -uo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
# shellcheck disable=SC1091
. "$ROOT/env.sh"
export PATH="$ANDROID_HOME/platform-tools:$PATH"
PKG="com.guido.app"
LOGDIR="$ROOT/test-logs"
mkdir -p "$LOGDIR"

say()  { printf '\n\033[1m%s\033[0m\n' "$*"; }
fail() { printf '\n\033[31;1m✖ %s\033[0m\n' "$*"; exit 1; }

command -v adb >/dev/null || fail "adb not found. Install it:  sdkmanager \"platform-tools\"  (then run this again)"

# ── 1. Phone connected? ─────────────────────────────────────────────────
DEVICES="$(adb devices | sed '1d' | grep -v '^$' || true)"
if [ -z "$DEVICES" ]; then
  fail "No phone found. Plug it in with USB, turn on Developer options → USB debugging, then run this again."
fi
if echo "$DEVICES" | grep -q unauthorized; then
  fail "Phone is 'unauthorized'. Unlock the phone and tap 'Allow' on the USB debugging popup (tick 'Always allow'), then run this again."
fi
if [ "$(echo "$DEVICES" | grep -c 'device$')" -gt 1 ]; then
  fail "More than one phone/emulator connected. Unplug the others (or set ANDROID_SERIAL)."
fi
say "✔ Phone: $(adb shell getprop ro.product.manufacturer | tr -d '\r') $(adb shell getprop ro.product.model | tr -d '\r'), Android $(adb shell getprop ro.build.version.release | tr -d '\r')"

# ── 2. Build + install ──────────────────────────────────────────────────
[ -f "$ROOT/android/app/google-services.json" ] || say "⚠ android/app/google-services.json is missing: AI features will say 'not set up'."
say "Building and installing Guido (1–3 minutes)…"
( cd "$ROOT/android" && ./gradlew -q installDebug ) || fail "Build/install failed (see above)."
say "✔ Installed."

# ── 3. Clear logs, launch ───────────────────────────────────────────────
adb logcat -c
adb shell monkey -p "$PKG" -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1 || fail "Couldn't launch $PKG."
say "Guido is opening on the phone. Waiting for the App Check debug token…"

# ── 4. App Check debug token ────────────────────────────────────────────
TOKEN=""
for _ in $(seq 1 30); do
  TOKEN="$(adb logcat -d -s DebugAppCheckProvider:* 2>/dev/null | grep -oE '[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}' | tail -1 || true)"
  [ -n "$TOKEN" ] && break
  sleep 1
done
if [ -n "$TOKEN" ]; then
  LINE="════════════════════════════════════════════════════════════"
  printf '\n\033[33;1m%s\n  APP CHECK DEBUG TOKEN (copy this):\n\n     %s\n\n  Paste it here:\n  Firebase console → project "guido" → Build → App Check → Apps tab\n  → Guido (Android, com.guido.app) → ⋮ menu → Manage debug tokens\n  → Add debug token → paste → Save.\n  (Only needed once per install. Reinstalling or clearing app data makes a new one.)\n%s\033[0m\n' "$LINE" "$TOKEN" "$LINE"
else
  say "⚠ No debug token seen in 30 s. If the app shows the language screen, pick a language; then check: adb logcat -s DebugAppCheckProvider GUIDO_APPCHECK"
fi

# ── 5. Test ─────────────────────────────────────────────────────────────
say "Now do the test on your phone (docs/PHONE_TEST.md). Press Enter here when done."
read -r _

# ── 6. Save + summary ───────────────────────────────────────────────────
STAMP="$(date +%Y-%m-%d_%H-%M-%S)"
OUT="$LOGDIR/phone-test-$STAMP.txt"
{
  echo "# Guido phone test $STAMP"
  echo "# Device: $(adb shell getprop ro.product.model | tr -d '\r'), Android $(adb shell getprop ro.build.version.release | tr -d '\r')"
  echo
  adb logcat -d -v time | grep -E 'GUIDO_|AndroidRuntime|DebugAppCheckProvider|FATAL EXCEPTION' || true
} > "$OUT"

AI_LINES="$(grep -E 'GUIDO_AI.*fn=.*source=' "$OUT" || true)"
count() { if [ -z "$AI_LINES" ]; then echo 0; else echo "$AI_LINES" | grep -c "source=$1" || true; fi; }
say "Summary"
echo "  AI calls on device : $(count ON_DEVICE)"
echo "  AI calls in cloud  : $(count CLOUD)"
echo "  AI calls failed    : $(count FAILED)"
echo "  AI not set up      : $(count NOT_CONFIGURED)"
if grep -q 'FATAL EXCEPTION' "$OUT"; then
  echo "  CRASH              : YES ✖"
  grep -A3 'FATAL EXCEPTION' "$OUT" | head -8 | sed 's/^/     /'
else
  echo "  Crash              : none ✔"
fi
ERRS="$(echo "$AI_LINES" | grep -oE 'error=[^ ].*' | grep -v 'error=null' | sort | uniq -c | sort -rn | head -5 || true)"
if [ -n "$ERRS" ]; then echo "  Top AI errors:"; echo "$ERRS" | sed 's/^/     /'; fi
grep -q 'App Check token FAILED' "$OUT" && echo "  ⚠ App Check token FAILED — is the debug token registered?"
echo
echo "  Full log: $OUT"
echo "  Send this file back (it contains the debug token; don't post it publicly)."
