#!/bin/bash
# 組み立てたアプリを仮のiPhoneで開き、画面を撮る（Mac だけで動く）
# どこで止まったかが GitHub の結果だけで分かるよう、段階ごとに終了コードを変える
APP=build/Build/Products/Release-iphonesimulator/App.app
ID=com.koirotalk.app
fail() { echo "NG: $2"; exit "$1"; }
# 仮のiPhoneは起動した直後に命令を受け付けないことがあるので、少し待ってやり直す
try() { for _ in 1 2 3 4; do "$@" && return 0; sleep 15; done; return 1; }

[ "$(plutil -extract CFBundleIdentifier raw "$APP/Info.plist")" = "$ID" ] || fail 41 "アプリの名札がちがう"
DEVICE=$(xcrun simctl list devices available -j | python3 -c "import json,sys; d=[x for k,v in json.load(sys.stdin)['devices'].items() if 'iOS' in k for x in v if x['name'].startswith('iPhone')]; print(d[-1]['udid'])") || fail 42 "仮のiPhoneがない"
xcrun simctl list devices | grep "$DEVICE"
xcrun simctl boot "$DEVICE"
xcrun simctl bootstatus "$DEVICE" > boot.log 2>&1 || { tail -5 boot.log; echo "起動の確認に失敗。続けて試す"; }
try xcrun simctl install "$DEVICE" "$APP" || fail 43 "アプリを入れられない"
try xcrun simctl launch "$DEVICE" "$ID" || fail 44 "アプリを開けない"
sleep 25
try xcrun simctl io "$DEVICE" screenshot screen.png || fail 45 "画面を撮れない"
xcrun simctl spawn "$DEVICE" launchctl list | grep "$ID" || fail 46 "アプリが途中で閉じた"
echo OK
