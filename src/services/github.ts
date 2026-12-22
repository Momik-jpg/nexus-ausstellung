// Öffentliche GitHub-REST-API ohne Token: höchstens 60 Anfragen pro Stunde und IP.
// Antworten werden 10 Minuten in localStorage zwischengespeichert.

export interface RepoInfo {
  fullName: string;
  url: string;
  description: string | null;
  stars: number;
  forks: number;
  openIssues: number;
  language: string | null;
  pushedAt: string;
  defaultBranch: string;
  commits: { sha: string; message: string; date: string; url: string }[];
  commitsUnavailable?: true;
  fetchedAt: number;
  fromCache: boolean;
}

const TTL = 10 * 60 * 1000;
const REQUEST_BUDGET_MS = 6000;
const pendingRepoReads = new Map<string, Promise<RepoInfo>>();

export class GitHubError extends Error {
  readonly kind: 'rate' | 'notfound' | 'network' | 'other';
  constructor(message: string, kind: GitHubError['kind']) {
    super(message);
    this.kind = kind;
  }
}

function deadlineError(): GitHubError {
  return new GitHubError('GitHub antwortet zu langsam. Versuche es später erneut.', 'network');
}

async function get<T>(url: string, signal: AbortSignal): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, { headers: { Accept: 'application/vnd.github+json' }, signal });
  } catch {
    if (signal.aborted) throw deadlineError();
    throw new GitHubError('Keine Verbindung zu GitHub', 'network');
  }
  if (res.status === 403 || res.status === 429) {
    const reset = Number(res.headers.get('x-ratelimit-reset')) * 1000;
    const when = reset ? new Date(reset).toLocaleTimeString('de-CH', { hour: '2-digit', minute: '2-digit' }) : 'später';
    throw new GitHubError(`GitHub-Limit erreicht, wieder ab ${when}`, 'rate');
  }
  if (res.status === 404) throw new GitHubError('Repository nicht gefunden oder privat', 'notfound');
  if (!res.ok) throw new GitHubError(`GitHub antwortet mit ${res.status}`, 'other');
  try {
    return await res.json() as T;
  } catch {
    if (signal.aborted) throw deadlineError();
    throw new GitHubError('GitHub-Daten konnten nicht gelesen werden.', 'other');
  }
}

export async function fetchRepo(repo: string, timeoutMs = REQUEST_BUDGET_MS): Promise<RepoInfo> {
  const key = `nexus.gh.${repo}`;
  const cached = readCached(repo);
  // Partial entries can be used offline but must not delay a fresh retry.
  if (cached && !cached.commitsUnavailable && Date.now() - cached.fetchedAt < TTL) return cached;

  const pending = pendingRepoReads.get(repo);
  if (pending) return pending;

  const request = fetchWithinBudget(repo, key, timeoutMs);
  pendingRepoReads.set(repo, request);
  try {
    return await request;
  } finally {
    pendingRepoReads.delete(repo);
  }
}

async function fetchWithinBudget(repo: string, key: string, timeoutMs: number): Promise<RepoInfo> {
  // One time budget for headers, JSON bodies, and both sequential requests.
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const base = `https://api.github.com/repos/${repo}`;
    const r = await get<{
      full_name: string; html_url: string; description: string | null; stargazers_count: number; forks_count: number;
      open_issues_count: number; language: string | null; pushed_at: string; default_branch: string;
    }>(base, controller.signal);
    let commits: RepoInfo['commits'] = [];
    let commitsUnavailable = false;
    try {
      const c = await get<{ sha: string; html_url: string; commit: { message: string; author: { date: string } | null } }[]>(`${base}/commits?per_page=6`, controller.signal);
      commits = c.map((x) => ({ sha: x.sha.slice(0, 7), message: x.commit.message.split('\n')[0], date: x.commit.author?.date ?? '', url: x.html_url }));
    } catch { commitsUnavailable = true; }
    const info: RepoInfo = {
      fullName: r.full_name, url: r.html_url, description: r.description, stars: r.stargazers_count, forks: r.forks_count,
      openIssues: r.open_issues_count, language: r.language, pushedAt: r.pushed_at, defaultBranch: r.default_branch,
      commits, ...(commitsUnavailable ? { commitsUnavailable: true as const } : {}),
      fetchedAt: Date.now(), fromCache: false
    };
    try {
      // Keep the last complete snapshot, including one written in another
      // tab while this request was running. Metadata alone may be a fallback
      // until a complete snapshot exists.
      const previous = commitsUnavailable ? readCached(repo) : null;
      if (!previous || previous.commitsUnavailable) localStorage.setItem(key, JSON.stringify(info));
    } catch { /* Speicher voll */ }
    return info;
  } finally {
    clearTimeout(timer);
  }
}

const str = (v: unknown): v is string => typeof v === 'string';
const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const strOrNull = (v: unknown) => v === null || str(v);

/** Ein beschädigter oder veralteter Cache-Eintrag darf die Ansicht nicht zum Absturz bringen. */
function isRepoInfo(v: unknown): v is RepoInfo {
  if (!v || typeof v !== 'object') return false;
  const r = v as Record<string, unknown>;
  return str(r.fullName) && str(r.url) && strOrNull(r.description) && num(r.stars) && num(r.forks)
    && num(r.openIssues) && strOrNull(r.language) && str(r.pushedAt) && str(r.defaultBranch) && num(r.fetchedAt)
    && Array.isArray(r.commits)
    && r.commits.every((c) => !!c && typeof c === 'object'
      && str((c as Record<string, unknown>).sha) && str((c as Record<string, unknown>).message)
      && str((c as Record<string, unknown>).date) && str((c as Record<string, unknown>).url));
}

/** Letzter gespeicherter Stand, egal wie alt. Für den Fall, dass die API gerade nicht antwortet. */
export function readCached(repo: string): RepoInfo | null {
  try {
    const c: unknown = JSON.parse(localStorage.getItem(`nexus.gh.${repo}`) || 'null');
    return isRepoInfo(c) ? { ...c, fromCache: true } : null;
  } catch {
    return null;
  }
}

export function relTime(iso: string): string {
  const d = (Date.now() - new Date(iso).getTime()) / 1000;
  const rtf = new Intl.RelativeTimeFormat('de-CH', { numeric: 'auto' });
  if (d < 3600) return rtf.format(-Math.round(d / 60), 'minute');
  if (d < 86400) return rtf.format(-Math.round(d / 3600), 'hour');
  if (d < 86400 * 30) return rtf.format(-Math.round(d / 86400), 'day');
  if (d < 86400 * 365) return rtf.format(-Math.round(d / (86400 * 30)), 'month');
  return rtf.format(-Math.round(d / (86400 * 365)), 'year');
}
