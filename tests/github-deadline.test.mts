import assert from 'node:assert/strict';
import { fetchRepo, GitHubError, readCached } from '../src/services/github.ts';

const repoJson = {
  full_name: 'fixture/example', html_url: 'https://github.com/fixture/example',
  description: 'Synthetic project', stargazers_count: 4, forks_count: 1,
  open_issues_count: 2, language: 'TypeScript', pushed_at: '2026-12-01T01:00:00Z', default_branch: 'main',
};

const storage = new Map<string, string>();
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
  getItem: (k: string) => storage.get(k) ?? null,
  setItem: (k: string, v: string) => storage.set(k, v),
} });
const originalFetch = globalThis.fetch;
const bounded = async <T,>(value: Promise<T>): Promise<T> => {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([value, new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error('The GitHub panel never settled')), 150);
    })]);
  } finally { if (timer) clearTimeout(timer); }
};
const untilAbort = (signal?: AbortSignal | null): Promise<never> => new Promise((_, reject) => {
  const rejectAbort = () => reject(new DOMException('fixture abort', 'AbortError'));
  if (signal?.aborted) rejectAbort();
  else signal?.addEventListener('abort', rejectAbort, { once: true });
});

try {
  let seen: AbortSignal | null | undefined;
  globalThis.fetch = (async (_url, opts) => {
    seen = opts?.signal;
    return untilAbort(seen);
  }) as typeof fetch;
  await assert.rejects(bounded(fetchRepo('fixture/example', 25)), (e: unknown) =>
    e instanceof GitHubError && e.kind === 'network' && /zu langsam/.test(e.message));
  assert.equal(seen?.aborted, true);

  let metadataSignal: AbortSignal | null | undefined;
  let historySignal: AbortSignal | null | undefined;
  globalThis.fetch = (async (url, opts) => {
    if (String(url).includes('/commits')) {
      historySignal = opts?.signal;
      return { ok: true, status: 200, json: () => untilAbort(historySignal) } as Response;
    }
    metadataSignal = opts?.signal;
    return new Response(JSON.stringify(repoJson), { status: 200 });
  }) as typeof fetch;
  const partial = await bounded(fetchRepo('fixture/example', 25));
  assert.equal(partial.fullName, 'fixture/example');
  assert.deepEqual(partial.commits, []);
  assert.equal(partial.commitsUnavailable, true);
  assert.equal(metadataSignal, historySignal);
  assert.equal(historySignal?.aborted, true);
  assert.equal(readCached('fixture/example')?.commitsUnavailable, true);

  // A previously written partial entry may be shown offline but must not
  // block a fresh attempt once GitHub can return commits again.
  globalThis.fetch = (async (url) => new Response(JSON.stringify(String(url).includes('/commits') ?
    [{ sha: 'abcdef123', html_url: 'https://github.com/fixture/example/commit/abcdef123',
      commit: { message: 'Synthetic change', author: null } }] : repoJson), { status: 200 })) as typeof fetch;
  const ok = await bounded(fetchRepo('fixture/example', 100));
  assert.equal(ok.commits[0]?.sha, 'abcdef1');
  assert.equal(ok.commitsUnavailable, undefined);
  assert.equal((await fetchRepo('fixture/example', 100)).fromCache, true);

  const key = 'nexus.gh.fixture/example';
  storage.set(key, JSON.stringify({ ...ok, fetchedAt: Date.now() - 11 * 60_000 }));
  const lastComplete = storage.get(key);
  globalThis.fetch = (async (url, opts) => {
    if (String(url).includes('/commits')) return untilAbort(opts?.signal);
    return new Response(JSON.stringify({ ...repoJson, stargazers_count: 5 }));
  }) as typeof fetch;
  const newerPartial = await bounded(fetchRepo('fixture/example', 25));
  assert.equal(newerPartial.stars, 5);
  assert.equal(newerPartial.commitsUnavailable, true);
  assert.equal(storage.get(key), lastComplete, 'do not replace a complete history with a partial response');
  assert.equal(readCached('fixture/example')?.commits[0]?.sha, 'abcdef1');

  globalThis.fetch = (async () => { throw new TypeError('fixture offline'); }) as typeof fetch;
  await assert.rejects(bounded(fetchRepo('fixture/example', 25)), (e: unknown) =>
    e instanceof GitHubError && e.kind === 'network');
  assert.equal(readCached('fixture/example')?.commits[0]?.message, 'Synthetic change');

  let recoveredCalls = 0;
  globalThis.fetch = (async (url) => {
    recoveredCalls++;
    return new Response(JSON.stringify(String(url).includes('/commits') ?
      [{ sha: '7777777a', html_url: 'https://github.com/fixture/example/commit/7777777a',
        commit: { message: 'Recovered history', author: null } }] :
      { ...repoJson, stargazers_count: 6 }), { status: 200 });
  }) as typeof fetch;
  const recovered = await bounded(fetchRepo('fixture/example', 100));
  assert.equal(recovered.stars, 6);
  assert.equal(recovered.commits[0]?.message, 'Recovered history');
  assert.equal(readCached('fixture/example')?.commits[0]?.sha, '7777777');
  assert.equal(recoveredCalls, 2);

  // A damaged or foreign cache entry is ignored instead of crashing the panel.
  for (const broken of ['{"fullName":"x"}', '{"broken', '[]', '42',
    JSON.stringify({ ...JSON.parse(storage.get('nexus.gh.fixture/example')!), commits: [{ sha: 1 }] })]) {
    storage.set('nexus.gh.fixture/broken', broken);
    assert.equal(readCached('fixture/broken'), null, `cache entry ${broken.slice(0, 40)} must be rejected`);
  }

} finally {
  globalThis.fetch = originalFetch;
  Reflect.deleteProperty(globalThis, 'localStorage');
}
console.log('NEXUS GitHub deadline and partial history tests passed.');
