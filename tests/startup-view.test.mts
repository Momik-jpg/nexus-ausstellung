import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const bootstrap = html.match(/<script>([\s\S]*?)<\/script>/)?.[1];
assert.ok(bootstrap, 'The pre-paint view chooser must remain inline.');

function selectedView(hash: string, stored: string | null, storageBlocked = false) {
  const documentElement = { className: '' };
  const reads: string[] = [];
  runInNewContext(bootstrap!, {
    document: { documentElement },
    location: { hash },
    localStorage: {
      getItem(key: string) {
        reads.push(key);
        if (storageBlocked) throw new Error('Storage unavailable');
        return stored;
      }
    }
  });
  return { view: documentElement.className, reads };
}

for (const hash of ['#projekte', '#%70rojekte']) {
  assert.deepEqual(selectedView(hash, '3d'), { view: 'js view-lite', reads: [] });
}
assert.equal(selectedView('', '3d').view, 'js view-3d');
assert.equal(selectedView('#orbit', '3d').view, 'js view-3d');
assert.equal(selectedView('', null).view, 'js view-lite');
assert.equal(selectedView('#%xx', '3d').view, 'js view-lite');
assert.equal(selectedView('', '3d', true).view, 'js view-lite');
console.log('ok direkter Kataloglink, gespeicherte Auswahl und sichere Startansicht');
