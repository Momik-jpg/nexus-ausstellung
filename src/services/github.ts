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
  fetchedAt: number;
  fromCache: boolean;
}

const TTL = 10 * 60 * 1000;

export class GitHubError extends Error {
  constructor(message: string, readonly kind: 'rate' | 'notfound' | 'network' | 'other') { super(message); }
}

async function get<T>(url: string): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, { headers: { Accept: 'application/vnd.github+json' } });
  } catch {
    throw new GitHubError('Keine Verbindung zu GitHub', 'network');
  }
  if (res.status === 403 || res.status === 429) {
    const reset = Number(res.headers.get('x-ratelimit-reset')) * 1000;
    const when = reset ? new Date(reset).toLocaleTimeString('de-CH', { hour: '2-digit', minute: '2-digit' }) : 'später';
    throw new GitHubError(`GitHub-Limit erreicht, wieder ab ${when}`, 'rate');
  }
  if (res.status === 404) throw new GitHubError('Repository nicht gefunden oder privat', 'notfound');
  if (!res.ok) throw new GitHubError(`GitHub antwortet mit ${res.status}`, 'other');
  return res.json() as Promise<T>;
}

export async function fetchRepo(repo: string): Promise<RepoInfo> {
  const key = `nexus.gh.${repo}`;
  try {
    const cached = JSON.parse(localStorage.getItem(key) || 'null') as RepoInfo | null;
    if (cached && Date.now() - cached.fetchedAt < TTL) return { ...cached, fromCache: true };
  } catch { /* kaputter Cache wird überschrieben */ }

  const base = `https://api.github.com/repos/${repo}`;
  const r = await get<{
    full_name: string; html_url: string; description: string | null; stargazers_count: number; forks_count: number;
    open_issues_count: number; language: string | null; pushed_at: string; default_branch: string;
  }>(base);
  let commits: RepoInfo['commits'] = [];
  try {
    const c = await get<{ sha: string; html_url: string; commit: { message: string; author: { date: string } | null } }[]>(`${base}/commits?per_page=6`);
    commits = c.map((x) => ({ sha: x.sha.slice(0, 7), message: x.commit.message.split('\n')[0], date: x.commit.author?.date ?? '', url: x.html_url }));
  } catch { /* leere Repos haben keine Commits */ }
  const info: RepoInfo = {
    fullName: r.full_name, url: r.html_url, description: r.description, stars: r.stargazers_count, forks: r.forks_count,
    openIssues: r.open_issues_count, language: r.language, pushedAt: r.pushed_at, defaultBranch: r.default_branch,
    commits, fetchedAt: Date.now(), fromCache: false
  };
  try { localStorage.setItem(key, JSON.stringify(info)); } catch { /* Speicher voll */ }
  return info;
}

/** Letzter gespeicherter Stand, egal wie alt. Für den Fall, dass die API gerade nicht antwortet. */
export function readCached(repo: string): RepoInfo | null {
  try {
    const c = JSON.parse(localStorage.getItem(`nexus.gh.${repo}`) || 'null') as RepoInfo | null;
    return c ? { ...c, fromCache: true } : null;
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
