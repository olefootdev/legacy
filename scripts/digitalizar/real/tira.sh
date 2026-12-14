W="C:/Users/imjon/AppData/Local/Temp/claude/s/513576982013/scratchpad/lug"
timeout 100 "/c/Program Files/Google/Chrome/Application/chrome.exe" --headless=new --user-data-dir="$W/prof2" --use-angle=swiftshader --enable-unsafe-swiftshader --no-first-run --hide-scrollbars --window-size=900,900 --virtual-time-budget=25000 --screenshot="$W/out/${1:?}.png" "http://localhost:5173/dev/digital?${2:?}&cam=rosto&limpo=1&foto=0&t=0" >/dev/null 2>&1
ls -la "out/${1:?}.png" | awk '{print $5,$9}'
