#!/bin/bash
# Leva os arquivos gerados (pasta de saída, 1º argumento; depois os ids) pro laboratório e guarda a fonte. Tudo fora do git.
R=$(cd "$(dirname "$0")/../.." && pwd); D=$R/public/partida3d/comprado/digital; F=$R/arte-comprada/digital-john; mkdir -p $F $D; cd "$1" || exit 1; shift
for i in "$@"; do [ -f forma_$i.bin ] || { echo "falta $i"; exit 1; }; cp forma_$i.bin normal_$i.bin tom_$i.json $D/; cp cabelo_$i.json tex_$i.png foto_$i.png $F/
  sips -s format jpeg -s formatOptions 88 tex_$i.png --out $D/rosto_$i.jpg >/dev/null; sips -Z 1024 -s format jpeg -s formatOptions 86 tex_$i.png --out $D/rosto1k_$i.jpg >/dev/null; done
cd $R && npx tsx scripts/digitalizar/cabelo-leve.mts
