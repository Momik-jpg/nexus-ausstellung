import assert from 'node:assert/strict';
import { fetchRepo, GitHubError } from '../src/services/github.ts';
const data = {
  full_name: 'fixture/example', html_url: 'https://github.com/fixture/example',
  description: null, stargazers_count: 4, forks_count: 1,
  open_issues_count: 2, language: 'TypeScript', pushed_at: '2026-12-01T01:00:00Z', default_branch: 'main',
};
const fakeStorage = new Map<string, string>();
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
  getItem: (k: string) => fakeStorage.get(k) ?? null,
  setItem: (k: string, v: string) => fakeStorage.set(k, v),
} });
const savedFetch = globalThis.fetch;
try {
  let metas = 0;
  let histories = 0;
  let ready = () => {};
  const gate = new Promise<void>(resolve => { ready = resolve; });
  globalThis.fetch = (async (url) => {
    if (String(url).includes('/commits')) {
      histories += 1;
      return new Response('[]');
    }
    metas += 1;
    await gate;
    return new Response(JSON.stringify(data));
  }) as typeof fetch;
  const first = fetchRepo('fixture/example');
  const second = fetchRepo('fixture/example');
  ready();
  assert.deepEqual(await Promise.all([first, second]).then(all => all.map(x => x.stars)), [4, 4]);
  assert.deepEqual([metas, histories], [1, 1], 'concurrent views should share a lookup');
  assert.equal((await fetchRepo('fixture/example')).fromCache, true);
  assert.deepEqual([metas, histories], [1, 1]);

  fakeStorage.clear();
  let fail = true;
  globalThis.fetch = (async (url) => {
    if (fail) throw new TypeError('fixture offline');
    return new Response(String(url).includes('/commits') ? '[]' : JSON.stringify(data));
  }) as typeof fetch;
  await assert.rejects(fetchRepo('fixture/example'), (e: unknown) => e instanceof GitHubError && e.kind === 'network');
  fail = false;
  assert.equal((await fetchRepo('fixture/example')).stars, 4, 'a failed shared lookup is retriable');
} finally {
  globalThis.fetch = savedFetch;
  Reflect.deleteProperty(globalThis, 'localStorage');
}
console.log('NEXUS shared in-flight lookups pass.');
