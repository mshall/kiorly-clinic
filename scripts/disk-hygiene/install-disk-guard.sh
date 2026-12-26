#!/bin/bash
# Installs/uninstalls the disk guard as a launchd user agent. Usage: [GUARD_LOG=<file outside any repo>] install-disk-guard.sh [--uninstall]
set -eu
LABEL="com.kiorly.disk-guard"
PLIST="$HOME/Library/LaunchAgents/$LABEL.plist"
DEST="$HOME/.kiorly-disk-guard"
UID_="$(id -u)"
if [ "${1:-}" = "--uninstall" ]; then
  launchctl bootout "gui/$UID_/$LABEL" 2>/dev/null || true
  rm -f "$PLIST"; echo "disabled (scripts left in $DEST)"; exit 0
fi
HERE="$(cd "$(dirname "$0")" && pwd)"
mkdir -p "$DEST"
cp "$HERE/disk-guard.sh" "$HERE/wt-clean.py" "$DEST/"; chmod +x "$DEST/disk-guard.sh"
cat > "$PLIST" <<PL
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>Label</key><string>$LABEL</string>
<key>ProgramArguments</key><array><string>/bin/bash</string><string>$DEST/disk-guard.sh</string></array>
<key>EnvironmentVariables</key><dict><key>GUARD_LOG</key><string>${GUARD_LOG:-$DEST/disk-guard.log}</string></dict>
<key>StartInterval</key><integer>1200</integer>
<key>RunAtLoad</key><true/>
<key>StandardOutPath</key><string>/dev/null</string>
<key>StandardErrorPath</key><string>/dev/null</string>
</dict></plist>
PL
launchctl bootout "gui/$UID_/$LABEL" 2>/dev/null || true
launchctl bootstrap "gui/$UID_" "$PLIST"
echo "installed $LABEL (every 20 min, RunAtLoad)"
