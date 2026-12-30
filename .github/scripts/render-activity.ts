import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

interface RepoInfo {
  name: string;
  full_name: string;
  fork: boolean;
  private: boolean;
  pushed_at: string;
}

interface CommitItem {
  sha: string;
  author?: { login?: string } | null;
  commit: {
    message: string;
    author: { name?: string; date: string };
  };
}

interface ActivityEntry {
  sha: string;
  repo: string;
  message: string;
  date: string;
}

interface Palette {
  bg: string;
  band: string;
  border: string;
  ink: string;
  secondary: string;
  muted: string;
  chipBg: string;
}

const LIGHT: Palette = {
  bg: "#FFFFFF",
  band: "#F5F5F5",
  border: "#E5E5E5",
  ink: "#000000",
  secondary: "#525252",
  muted: "#595959",
  chipBg: "#F5F5F5",
};

const DARK: Palette = {
  bg: "#111111",
  band: "#1A1A1A",
  border: "#2A2A2A",
  ink: "#FFFFFF",
  secondary: "#B3B3B3",
  muted: "#A3A3A3",
  chipBg: "#1A1A1A",
};

const USERNAME = "ryzecl";

function escapeXml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function cleanCommitSubject(raw: string, maxLen = 58): string {
  const firstLine = (raw.split(/\r?\n/)[0] ?? "").trim();
  const sanitized = firstLine
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/[\u{1F300}-\u{1FAFF}\u2600-\u27BF]/gu, "")
    .replace(/\s+/g, " ")
    .trim();
  if (sanitized.length <= maxLen) return sanitized;
  return sanitized.slice(0, maxLen - 3).trimEnd() + "...";
}

function isBotCommit(item: CommitItem): boolean {
  const login = (item.author?.login ?? "").toLowerCase();
  const authorName = (item.commit.author?.name ?? "").toLowerCase();
  const message = item.commit.message ?? "";
  if (login === "github-actions[bot]" || authorName === "github-actions[bot]") return true;
  if (message.toLowerCase().startsWith("chore(bot):")) return true;
  if (message.includes("[skip ci]")) return true;
  return false;
}

function renderActivitySvg(
  theme: "light" | "dark",
  p: Palette,
  mode: "data" | "empty" | "error",
  entries: ActivityEntry[],
  updatedDate: string,
): string {
  const titleId = `activity-${theme}-title`;
  const clipId = `activity-${theme}-clip`;

  let body = "";
  let metaRight = "";

  if (mode === "error") {
    metaRight = "SYNC UNAVAILABLE";
    body = `
  <text x="36" y="106" class="semibold" font-size="14.5" fill="${p.ink}">Unable to sync GitHub activity right now.</text>
  <text x="36" y="130" class="sans" font-size="13" fill="${p.secondary}">Next scheduled refresh runs automatically every 6 hours.</text>`;
  } else if (mode === "empty" || entries.length === 0) {
    metaRight = "0 RECENT COMMITS";
    body = `
  <text x="36" y="106" class="semibold" font-size="14.5" fill="${p.ink}">No recent public commits found yet.</text>
  <text x="36" y="130" class="sans" font-size="13" fill="${p.secondary}">Push to a public repository to populate this feed.</text>`;
  } else {
    metaRight = `UPDATED ${updatedDate}`;
    const rowTops = [42, 94, 146];
    body = entries
      .slice(0, 3)
      .map((entry, idx) => {
        const top = rowTops[idx];
        const centerY = top + 26;
        const sha = escapeXml(entry.sha.slice(0, 7));
        const repo = escapeXml(entry.repo);
        const msg = escapeXml(entry.message);
        const date = escapeXml(entry.date);
        const divider =
          idx < entries.slice(0, 3).length - 1
            ? `<line x1="36" y1="${top + 52}" x2="804" y2="${top + 52}" stroke="${p.border}" stroke-width="1" />`
            : "";
        return `
  <rect x="36" y="${centerY - 12}" width="66" height="24" rx="6" fill="${p.chipBg}" stroke="${p.border}" stroke-width="1" />
  <text x="69" y="${centerY + 4}" class="mono" font-size="11" font-weight="500" fill="${p.ink}" text-anchor="middle">${sha}</text>
  <text x="116" y="${centerY + 4}" class="semibold" font-size="12.5" fill="${p.ink}">${repo}</text>
  <text x="246" y="${centerY + 4}" class="sans" font-size="12.5" fill="${p.secondary}">${msg}</text>
  <text x="804" y="${centerY + 4}" class="mono" font-size="11" font-weight="500" fill="${p.muted}" text-anchor="end">${date}</text>
  ${divider}`;
      })
      .join("");
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 840 198" width="840" height="198" role="img" aria-labelledby="${titleId}">
  <title id="${titleId}">Recent public commits by @${USERNAME}</title>
  <defs>
    <clipPath id="${clipId}">
      <rect x="12" y="6" width="816" height="186" rx="8" />
    </clipPath>
  </defs>
  <style>
    .semibold { font-family: 'Manrope', -apple-system, BlinkMacSystemFont, 'Segoe UI', 'Helvetica Neue', Arial, sans-serif; font-weight: 600; }
    .sans     { font-family: 'Manrope', -apple-system, BlinkMacSystemFont, 'Segoe UI', 'Helvetica Neue', Arial, sans-serif; font-weight: 400; }
    .mono     { font-family: 'JetBrains Mono', ui-monospace, 'SFMono-Regular', Consolas, 'Liberation Mono', monospace; }
  </style>

  <g clip-path="url(#${clipId})">
    <rect x="12" y="6" width="816" height="186" fill="${p.bg}" />
    <rect x="12" y="6" width="816" height="36" fill="${p.band}" />
  </g>
  <line x1="12" y1="42" x2="828" y2="42" stroke="${p.border}" stroke-width="1" />
  <rect x="12" y="6" width="816" height="186" rx="8" fill="none" stroke="${p.border}" stroke-width="1" />

  <text x="36" y="28" class="mono" font-size="11" font-weight="500" fill="${p.muted}" letter-spacing="0.4">RECENT PUBLIC COMMITS</text>
  <text x="804" y="28" class="mono" font-size="11" font-weight="500" fill="${p.muted}" text-anchor="end">${metaRight}</text>
${body}
</svg>
`;
}

async function fetchJson<T>(url: string, headers: Record<string, string>): Promise<T> {
  const res = await fetch(url, { headers });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} for ${url}`);
  }
  return (await res.json()) as T;
}

const args = process.argv.slice(2);
const allowErrorSvg = args.includes("--allow-error-svg");
const root = resolve(import.meta.dir, "../..");
const assetsDir = resolve(root, "assets");
const lightPath = resolve(assetsDir, "activity-light.svg");
const darkPath = resolve(assetsDir, "activity-dark.svg");
const today = new Date().toISOString().slice(0, 10);

const headers: Record<string, string> = {
  "User-Agent": "ryzecl-profile-activity",
  Accept: "application/vnd.github+json",
};
if (process.env.GITHUB_TOKEN) {
  headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
}

try {
  const repos = await fetchJson<RepoInfo[]>(
    `https://api.github.com/users/${USERNAME}/repos?sort=pushed&per_page=8&type=owner`,
    headers,
  );
  const targets = repos.filter((r) => !r.fork && !r.private).slice(0, 6);

  const collected: ActivityEntry[] = [];
  const seenShas = new Set<string>();

  for (const repo of targets) {
    try {
      const commits = await fetchJson<CommitItem[]>(
        `https://api.github.com/repos/${repo.full_name}/commits?per_page=5`,
        headers,
      );
      for (const c of commits) {
        if (isBotCommit(c)) continue;
        if (seenShas.has(c.sha)) continue;
        seenShas.add(c.sha);
        collected.push({
          sha: c.sha,
          repo: repo.name.length > 16 ? repo.name.slice(0, 15) + "..." : repo.name,
          message: cleanCommitSubject(c.commit.message),
          date: c.commit.author.date.slice(0, 10),
        });
      }
    } catch (repoErr) {
      console.warn(`WARN: skipped ${repo.full_name}: ${String(repoErr)}`);
    }
  }

  collected.sort((a, b) => b.date.localeCompare(a.date));
  const top = collected.slice(0, 3);
  const mode = top.length > 0 ? "data" : "empty";

  mkdirSync(assetsDir, { recursive: true });
  writeFileSync(lightPath, renderActivitySvg("light", LIGHT, mode, top, today), "utf8");
  writeFileSync(darkPath, renderActivitySvg("dark", DARK, mode, top, today), "utf8");
  console.log(`ACTIVITY_${mode.toUpperCase()}: ${top.length} commits rendered.`);
} catch (err) {
  console.warn(`ERROR: failed to fetch activity: ${String(err)}`);
  if (allowErrorSvg || !existsSync(lightPath) || !existsSync(darkPath)) {
    mkdirSync(assetsDir, { recursive: true });
    writeFileSync(lightPath, renderActivitySvg("light", LIGHT, "error", [], today), "utf8");
    writeFileSync(darkPath, renderActivitySvg("dark", DARK, "error", [], today), "utf8");
    console.log("ACTIVITY_ERROR: wrote error state SVGs.");
  } else {
    console.log("ACTIVITY_KEEP: preserved existing activity SVGs.");
  }
}
