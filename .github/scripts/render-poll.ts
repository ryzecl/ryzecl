import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

type Choice = "bun" | "node";

interface PollData {
  question: string;
  updatedAt: string | null;
  voters: Record<string, Choice>;
}

interface Palette {
  bg: string;
  band: string;
  border: string;
  ink: string;
  secondary: string;
  muted: string;
  barPrimary: string;
  barSecondary: string;
  track: string;
}

const LIGHT: Palette = {
  bg: "#FFFFFF",
  band: "#F5F5F5",
  border: "#E5E5E5",
  ink: "#000000",
  secondary: "#525252",
  muted: "#595959",
  barPrimary: "#000000",
  barSecondary: "#525252",
  track: "#F5F5F5",
};

const DARK: Palette = {
  bg: "#111111",
  band: "#1A1A1A",
  border: "#2A2A2A",
  ink: "#FFFFFF",
  secondary: "#B3B3B3",
  muted: "#A3A3A3",
  barPrimary: "#FFFFFF",
  barSecondary: "#A3A3A3",
  track: "#1A1A1A",
};

function escapeXml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function sanitizeText(value: string): string {
  return value
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/[\u{1F300}-\u{1FAFF}\u2600-\u27BF]/gu, "")
    .trim();
}

function renderPollSvg(
  theme: "light" | "dark",
  p: Palette,
  data: PollData,
  bunCount: number,
  nodeCount: number,
): string {
  const total = bunCount + nodeCount;
  const bunPct = total === 0 ? 0 : Math.round((bunCount / total) * 100);
  const nodePct = total === 0 ? 0 : 100 - bunPct;
  const trackWidth = 768;
  const bunWidth = total === 0 ? 0 : Math.round((bunPct / 100) * trackWidth);
  const nodeWidth = total === 0 ? 0 : Math.round((nodePct / 100) * trackWidth);

  const metaRight =
    total === 0
      ? "0 votes yet &#183; Cast the first vote below"
      : `${total} ${total === 1 ? "vote" : "votes"} &#183; 1 vote per GitHub account`;

  const question = escapeXml(sanitizeText(data.question));
  const titleId = `poll-${theme}-title`;
  const clipId = `poll-${theme}-clip`;

  const bunBar =
    bunWidth > 0
      ? `<rect x="36" y="106" width="${bunWidth}" height="12" rx="6" fill="${p.barPrimary}" />`
      : "";
  const nodeBar =
    nodeWidth > 0
      ? `<rect x="36" y="148" width="${nodeWidth}" height="12" rx="6" fill="${p.barSecondary}" />`
      : "";

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 840 204" width="840" height="204" role="img" aria-labelledby="${titleId}">
  <title id="${titleId}">Community Poll: ${question} Bun ${bunCount} votes (${bunPct}%), Node.js ${nodeCount} votes (${nodePct}%)</title>
  <defs>
    <clipPath id="${clipId}">
      <rect x="12" y="6" width="816" height="192" rx="8" />
    </clipPath>
  </defs>
  <style>
    .semibold { font-family: 'Manrope', -apple-system, BlinkMacSystemFont, 'Segoe UI', 'Helvetica Neue', Arial, sans-serif; font-weight: 600; }
    .medium   { font-family: 'Manrope', -apple-system, BlinkMacSystemFont, 'Segoe UI', 'Helvetica Neue', Arial, sans-serif; font-weight: 500; }
    .mono     { font-family: 'JetBrains Mono', ui-monospace, 'SFMono-Regular', Consolas, 'Liberation Mono', monospace; }
  </style>

  <g clip-path="url(#${clipId})">
    <rect x="12" y="6" width="816" height="192" fill="${p.bg}" />
    <rect x="12" y="6" width="816" height="36" fill="${p.band}" />
  </g>
  <line x1="12" y1="42" x2="828" y2="42" stroke="${p.border}" stroke-width="1" />
  <rect x="12" y="6" width="816" height="192" rx="8" fill="none" stroke="${p.border}" stroke-width="1" />

  <text x="36" y="28" class="mono" font-size="11" font-weight="500" fill="${p.muted}" letter-spacing="0.4">LIVE COMMUNITY POLL</text>
  <text x="804" y="28" class="mono" font-size="11" font-weight="500" fill="${p.muted}" text-anchor="end">${metaRight}</text>

  <text x="36" y="74" class="semibold" font-size="17.5" fill="${p.ink}" letter-spacing="-0.4">${question}</text>

  <text x="36" y="99" class="medium" font-size="13" fill="${p.ink}">Bun</text>
  <text x="804" y="99" class="mono" font-size="12" font-weight="500" fill="${p.secondary}" text-anchor="end">${bunCount} (${bunPct}%)</text>
  <rect x="36" y="106" width="${trackWidth}" height="12" rx="6" fill="${p.track}" stroke="${p.border}" stroke-width="1" />
  ${bunBar}

  <text x="36" y="141" class="medium" font-size="13" fill="${p.ink}">Node.js</text>
  <text x="804" y="141" class="mono" font-size="12" font-weight="500" fill="${p.secondary}" text-anchor="end">${nodeCount} (${nodePct}%)</text>
  <rect x="36" y="148" width="${trackWidth}" height="12" rx="6" fill="${p.track}" stroke="${p.border}" stroke-width="1" />
  ${nodeBar}

  <text x="36" y="182" class="mono" font-size="11.5" font-weight="500" fill="${p.muted}">Click a button below and submit the pre-filled Issue. Updates automatically.</text>
</svg>
`;
}

function getArg(args: string[], flag: string): string | undefined {
  const idx = args.indexOf(flag);
  if (idx !== -1 && idx + 1 < args.length) return args[idx + 1];
  return undefined;
}

function writeGithubOutput(key: string, value: string): void {
  const outputPath = process.env.GITHUB_OUTPUT;
  if (outputPath) {
    appendFileSync(outputPath, `${key}=${value}\n`, "utf8");
  }
}

const args = process.argv.slice(2);
const fromIssue = args.includes("--from-issue");
const dryRun = args.includes("--dry-run");
const root = resolve(import.meta.dir, "../..");
const dataPath = resolve(root, ".github/data/poll.json");
const assetsDir = resolve(root, "assets");

const data: PollData = JSON.parse(readFileSync(dataPath, "utf8"));
let recordedChoice: Choice | null = null;
let recordedUser: string | null = null;

if (fromIssue) {
  const rawTitle = (process.env.ISSUE_TITLE ?? "").trim().toLowerCase();
  const rawUser = (process.env.ISSUE_USER ?? "").trim().toLowerCase();
  const match = rawTitle.match(/^poll:(bun|node)\b/);
  if (!match || !rawUser) {
    console.log("SKIP: not a valid poll issue");
    writeGithubOutput("recorded", "false");
    process.exit(0);
  }
  recordedChoice = match[1] as Choice;
  recordedUser = rawUser;
  data.voters[recordedUser] = recordedChoice;
  data.updatedAt = new Date().toISOString().slice(0, 10);
} else {
  const voteArg = getArg(args, "--vote")?.toLowerCase();
  const userArg = getArg(args, "--user")?.trim().toLowerCase();
  if (voteArg) {
    if (voteArg !== "bun" && voteArg !== "node") {
      console.error(`Invalid --vote value: ${voteArg}. Expected "bun" or "node".`);
      process.exit(1);
    }
    if (!userArg) {
      console.error("--user is required when using --vote.");
      process.exit(1);
    }
    recordedChoice = voteArg;
    recordedUser = userArg;
    data.voters[recordedUser] = recordedChoice;
    data.updatedAt = new Date().toISOString().slice(0, 10);
  }
}

let bunCount = 0;
let nodeCount = 0;
for (const vote of Object.values(data.voters)) {
  if (vote === "bun") bunCount += 1;
  if (vote === "node") nodeCount += 1;
}

const lightSvg = renderPollSvg("light", LIGHT, data, bunCount, nodeCount);
const darkSvg = renderPollSvg("dark", DARK, data, bunCount, nodeCount);

if (dryRun) {
  console.log(`DRY_RUN: total=${bunCount + nodeCount} bun=${bunCount} node=${nodeCount}`);
  if (recordedChoice && recordedUser) {
    console.log(`RECORDED=${recordedChoice} USER=${recordedUser}`);
  }
  process.exit(0);
}

mkdirSync(assetsDir, { recursive: true });
writeFileSync(dataPath, JSON.stringify(data, null, 2) + "\n", "utf8");
writeFileSync(resolve(assetsDir, "poll-light.svg"), lightSvg, "utf8");
writeFileSync(resolve(assetsDir, "poll-dark.svg"), darkSvg, "utf8");

if (recordedChoice) {
  console.log(`RECORDED=${recordedChoice}`);
  writeGithubOutput("recorded", "true");
  writeGithubOutput("choice", recordedChoice === "bun" ? "Bun" : "Node.js");
  writeGithubOutput("bun_count", String(bunCount));
  writeGithubOutput("node_count", String(nodeCount));
  writeGithubOutput("total", String(bunCount + nodeCount));
} else {
  console.log(`RENDERED: total=${bunCount + nodeCount} bun=${bunCount} node=${nodeCount}`);
  writeGithubOutput("recorded", "false");
}
