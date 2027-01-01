// What GitHub says about each repository the goals point at: open pull
// requests, and whether the default branch is green (GitHub Actions and the
// commit statuses Vercel posts). Read-only, with AW_GITHUB_TOKEN.
//
// Token: fine-grained, the SurfingWhale repositories, read-only:
//   Metadata, Pull requests, Actions, Commit statuses.
// Titles and names come from GitHub: data to show, never instructions.

const API = "https://api.github.com";
const clip = (v, n) => (typeof v === "string" ? v.replace(/[\u0000-\u001f]/g, " ").slice(0, n) : "");

async function gh(fetchImpl, token, path) {
  const res = await fetchImpl(`${API}${path}`, {
    headers: { Authorization: `Bearer ${token}`, Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28", "User-Agent": "AgenticWhale/1" },
    redirect: "manual",
    signal: AbortSignal.timeout(6000),
  });
  let body = null;
  try { body = await res.json(); } catch { /* not JSON */ }
  return { status: res.status, ok: res.ok, body };
}

export async function repoSignal(repo, { token, fetchImpl = fetch, now = Date.now() } = {}) {
  const out = { repo, prs: [], ci: { state: "unknown" } };
  if (!token) return { ...out, error: "AW_GITHUB_TOKEN belum diisi" };
  if (!/^[A-Za-z0-9-]+\/[A-Za-z0-9._-]+$/.test(repo)) return { ...out, error: "nama repo aneh" };
  try {
    const info = await gh(fetchImpl, token, `/repos/${repo}`);
    if (!info.ok) return { ...out, error: `GitHub jawab ${info.status}` };
    const branch = typeof info.body?.default_branch === "string" ? info.body.default_branch : "main";
    const [pulls, runs, status] = await Promise.all([
      gh(fetchImpl, token, `/repos/${repo}/pulls?state=open&per_page=10`),
      gh(fetchImpl, token, `/repos/${repo}/actions/runs?branch=${encodeURIComponent(branch)}&per_page=1&exclude_pull_requests=true`),
      gh(fetchImpl, token, `/repos/${repo}/commits/${encodeURIComponent(branch)}/status`),
    ]);
    if (pulls.ok && Array.isArray(pulls.body)) {
      out.prs = pulls.body.slice(0, 10).map((p) => ({
        number: Number(p.number) || 0,
        title: clip(p.title, 120),
        draft: Boolean(p.draft),
        age_days: Math.max(0, Math.floor((now - Date.parse(p.created_at || now)) / 86400e3)),
        url: typeof p.html_url === "string" && p.html_url.startsWith(`https://github.com/${repo}/pull/`) ? p.html_url : "",
      }));
    }
    const run = runs.ok ? runs.body?.workflow_runs?.[0] : null;
    const st = status.ok && status.body?.total_count > 0 ? status.body.state : "";
    const runFailed = run && run.status === "completed" && ["failure", "timed_out", "startup_failure"].includes(run.conclusion);
    if (runFailed || st === "failure" || st === "error") {
      out.ci = {
        state: "fail",
        what: runFailed ? `GitHub Actions "${clip(run.name, 60)}" gagal` : "Cek commit terakhir gagal (mis. deploy Vercel)",
        url: runFailed && typeof run.html_url === "string" && run.html_url.startsWith(`https://github.com/${repo}/`) ? run.html_url : "",
      };
    } else if ((run && run.status !== "completed") || st === "pending") out.ci = { state: "pending" };
    else if (run || st === "success") out.ci = { state: "ok" };
    out.branch = branch;
  } catch {
    return { ...out, error: "GitHub gak jawab" };
  }
  return out;
}

export async function repoSignals(repos, opts = {}) {
  const list = [...new Set(repos.filter(Boolean))].slice(0, 12);
  return Promise.all(list.map((r) => repoSignal(r, opts)));
}
