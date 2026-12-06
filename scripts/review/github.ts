// Minimal GitHub REST client for the review jobs (GITHUB_TOKEN from the workflow). No dependencies.
const API = 'https://api.github.com';

export class GitHub {
  readonly repo: string;
  readonly #token: string;

  constructor(repo: string, token: string) {
    this.repo = repo;
    this.#token = token;
  }

  async call<T>(method: string, path: string, body?: unknown): Promise<T> {
    const res = await fetch(`${API}/repos/${this.repo}${path}`, {
      method,
      headers: {
        authorization: `Bearer ${this.#token}`,
        accept: 'application/vnd.github+json',
        'x-github-api-version': '2022-11-28',
        ...(body === undefined ? {} : { 'content-type': 'application/json' }),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    if (res.status === 204) return undefined as T;
    const text = await res.text();
    if (!res.ok) throw new Error(`GitHub ${method} ${path}: ${res.status} ${text.slice(0, 300)}`);
    return (text ? JSON.parse(text) : undefined) as T;
  }

  /** Every page of a list endpoint (per_page=100). */
  async all<T>(path: string): Promise<T[]> {
    const out: T[] = [];
    for (let page = 1; page <= 50; page++) {
      const sep = path.includes('?') ? '&' : '?';
      const items = await this.call<T[]>('GET', `${path}${sep}per_page=100&page=${page}`);
      out.push(...items);
      if (items.length < 100) break;
    }
    return out;
  }

  /** Create or update the single comment that carries `marker`. */
  async upsertComment(pr: number, marker: string, body: string): Promise<void> {
    const comments = await this.all<{ id: number; body?: string; user?: { login: string; type: string } }>(`/issues/${pr}/comments`);
    const mine = comments.find((c) => c.user?.type === 'Bot' && c.body?.includes(marker));
    const full = `${marker}\n${body}`;
    if (mine) await this.call('PATCH', `/issues/comments/${mine.id}`, { body: full });
    else await this.call('POST', `/issues/${pr}/comments`, { body: full });
  }

  async ensureLabel(name: string, color: string, description: string): Promise<void> {
    try {
      await this.call('GET', `/labels/${encodeURIComponent(name)}`);
    } catch {
      await this.call('POST', '/labels', { name, color, description });
    }
  }

  async labels(pr: number): Promise<string[]> {
    const ls = await this.call<{ name: string }[]>('GET', `/issues/${pr}/labels`);
    return ls.map((l) => l.name);
  }

  async addLabel(pr: number, name: string): Promise<void> {
    await this.call('POST', `/issues/${pr}/labels`, { labels: [name] });
  }

  /** Remove a label. "Not there" is fine; any other failure throws, so a gate never passes by accident. */
  async removeLabel(pr: number, name: string): Promise<void> {
    try {
      await this.call('DELETE', `/issues/${pr}/labels/${encodeURIComponent(name)}`);
    } catch (e) {
      if (!/: 404 /.test((e as Error).message)) throw e;
    }
  }
}

/** Make model or comment text safe to put in a Markdown table: no pipes, no @mentions, no HTML. */
export function mdCell(s: string, max = 400): string {
  const t = s.length > max ? `${s.slice(0, max)}...` : s;
  return t
    .replace(/[\r\n]+/g, ' ')
    .replace(/\|/g, '\\|')
    .replace(/</g, '&lt;')
    .replace(/@/g, '@​')
    .replace(/`/g, "'");
}
