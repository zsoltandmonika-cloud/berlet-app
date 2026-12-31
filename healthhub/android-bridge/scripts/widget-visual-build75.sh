#!/usr/bin/env bash
set -euo pipefail
mkdir -p widget-visual
adb install -r healthhub/android-bridge/app/build/outputs/apk/debug/app-debug.apk
adb install -r healthhub/android-bridge/app/build/outputs/apk/androidTest/debug/app-debug-androidTest.apk
adb shell am instrument -w -r hu.zsoltmonika.healthhubbridge.test/hu.zsoltmonika.healthhubbridge.WidgetVisualProbe | tee widget-visual/probe.log
grep -q 'INSTRUMENTATION_CODE: -1' widget-visual/probe.log
grep -q 'Six real RemoteViews render probes captured' widget-visual/probe.log
! grep -q 'VISUAL_PROBE_FAILED' widget-visual/probe.log
for profile in m z; do
  for kind in mail agenda month; do
    adb exec-out run-as hu.zsoltmonika.healthhubbridge cat "files/widget-visual/$profile-$kind.png" > "widget-visual/$profile-$kind.png"
    test -s "widget-visual/$profile-$kind.png"
  done
done
