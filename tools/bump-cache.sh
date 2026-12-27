#!/bin/bash
# 1. Trägt den Fingerabdruck des App-Skripts in die Content-Security-Policy von index.html ein: Der Browser führt nur genau
#    dieses Skript aus, eingeschleuster Code läuft nicht. Fehlt der Schritt, startet die App nicht (der Klicktest meldet das).
# 2. Setzt die Cache-Version in sw.js auf den Fingerabdruck von index.html + engine/aos-engine.js.
# Nach jeder Änderung an index.html oder an der Engine ausführen: ./tools/bump-cache.sh
cd "$(dirname "$0")/.." || exit 1
python3 - <<'PY' || exit 1
import base64, hashlib, re
s = open('index.html', encoding='utf-8', newline='').read()
teile = re.findall(r'<script>(.*?)</script>', s, re.S)
assert len(teile) == 1, 'index.html muss genau ein eingebettetes Skript haben'
h = base64.b64encode(hashlib.sha256(teile[0].encode()).digest()).decode()
neu, n = re.subn(r"'sha256-[^']*'", "'sha256-" + h + "'", s, count=1)
assert n == 1, 'Fingerabdruck in der Content-Security-Policy fehlt'
open('index.html', 'w', encoding='utf-8', newline='').write(neu)
print('Skript-Fingerabdruck:', h)
PY
neu="aos-$(cat index.html engine/aos-engine.js | sha1sum | cut -c1-12)"
sed -i.bak "s/^const CACHE = 'aos-[0-9a-f]*';/const CACHE = '$neu';/" sw.js && rm -f sw.js.bak
echo "Cache-Version: $neu"
