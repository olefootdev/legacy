rm -f out/fim.txt; "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless=new --user-data-dir=$PWD/prof --use-angle=swiftshader --enable-unsafe-swiftshader --no-first-run http://127.0.0.1:8791/$1 >/dev/null 2>&1 & C=$!
for i in $(seq 1 3000); do [ -f out/fim.txt ] && break; sleep 1; done; kill $C; cat out/fim.txt
