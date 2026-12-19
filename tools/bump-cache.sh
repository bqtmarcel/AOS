#!/bin/bash
# Setzt die Cache-Version in sw.js auf den Fingerabdruck von index.html + engine/aos-engine.js.
# Nach jeder Änderung an index.html oder an der Engine ausführen: ./tools/bump-cache.sh
cd "$(dirname "$0")/.." || exit 1
neu="aos-$(cat index.html engine/aos-engine.js | sha1sum | cut -c1-12)"
sed -i.bak "s/^const CACHE = 'aos-[0-9a-f]*';/const CACHE = '$neu';/" sw.js && rm -f sw.js.bak
echo "Cache-Version: $neu"
