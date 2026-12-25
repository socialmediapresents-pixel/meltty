#!/bin/bash
# 組み立てたアプリを仮のiPhoneで開き、画面を撮る（Mac だけで動く）
# どこで止まったかが GitHub の結果だけで分かるよう、段階ごとに終了コードを変える
APP=build/Build/Products/Release-iphonesimulator/App.app
ID=com.koirotalk.app
fail() { echo "NG: $2"; exit "$1"; }
# 仮のiPhoneは起動した直後に命令を受け付けないことがあるので、少し待ってやり直す
try() { for _ in 1 2 3 4; do "$@" && return 0; sleep 15; done; return 1; }

[ "$(plutil -extract CFBundleIdentifier raw "$APP/Info.plist")" = "$ID" ] || fail 41 "アプリの名札がちがう"
# 画面が2つある折りたたみ型などでは撮影に失敗しうるので、ふつうの形の iPhone を選ぶ
DEVICE=$(xcrun simctl list devices available -j | python3 -c "
import json, re, sys
found = [x for k, v in json.load(sys.stdin)['devices'].items() if 'iOS' in k for x in v if x['name'].startswith('iPhone')]
plain = [x for x in found if re.fullmatch(r'iPhone \d+( Pro)?', x['name'])]
print((plain or found)[-1]['udid'])") || fail 42 "仮のiPhoneがない"
xcrun simctl list devices | grep "$DEVICE"
xcrun simctl boot "$DEVICE"
xcrun simctl bootstatus "$DEVICE" > boot.log 2>&1 || { tail -5 boot.log; echo "起動の確認に失敗。続けて試す"; }
try xcrun simctl install "$DEVICE" "$APP" || fail 43 "アプリを入れられない"
try xcrun simctl launch "$DEVICE" "$ID" || fail 44 "アプリを開けない"
sleep 25
alive() { xcrun simctl spawn "$DEVICE" launchctl list | grep "$ID"; }
alive || fail 46 "アプリが途中で閉じた"

shot() { xcrun simctl io "$DEVICE" screenshot "$@" "$PWD/screen.png" 2>&1 && [ -s screen.png ]; }
# 画面の出ない Mac では撮れないことがあるので、仮のiPhoneの窓を出して、最後は Mac の画面ごと撮る
window() {
  open -a Simulator --args -CurrentDeviceUDID "$DEVICE"
  sleep 20
  shot --type=png --mask=ignored || { screencapture -x "$PWD/screen.png" 2>&1 && [ -s screen.png ]; }
}
shot --type=png || shot --type=png --mask=ignored || window || { xcrun simctl io "$DEVICE" enumerate | grep -iE "class|display" | head; fail 45 "アプリは動いているが、画面を撮れない"; }
alive || fail 46 "アプリが途中で閉じた"
echo OK
