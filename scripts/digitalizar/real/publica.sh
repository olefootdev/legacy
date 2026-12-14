set -e; cd /c/projetors-dev/olefootv-11; S=/c/Users/imjon/AppData/Local/Temp/claude/s/513576982013/scratchpad/lug; D=public/partida3d/comprado/digital; F=arte-comprada/digital-john; export PATH="/c/Program Files/nodejs:$PATH"
cp $S/www/v/novo/forma.bin $D/forma_900.bin; cp $S/www/v/novo/normal.bin $D/normal_900.bin; cp $S/www/v/novo/cab.png $D/cabelofoto_900.png; cp $S/out/cabelo_900.json $F/cabelo_900.json; cp $S/www/v/novo/tex.png $F/tex_900.png
[ -f $S/out/tom_novo.json ] && cp $S/out/tom_novo.json $D/tom_900.json || cp $S/out/tom_900.json $D/tom_900.json
/c/projetors-dev/UIKA/.venv/Scripts/python -c "
from PIL import Image
t=Image.open('$F/tex_900.png').convert('RGB');t.save('$D/rosto_900.jpg',quality=92);t.resize((1024,1024),Image.LANCZOS).save('$D/rosto1k_900.jpg',quality=88)"
mkdir -p $S/bk; cp $D/cabelo*_0*.bin $S/bk/ 
OLE_CORPO=comprado npx tsx scripts/digitalizar/cabelo-leve.mts | grep ^900
cp $S/bk/*.bin $D/
