// scripts/run-ticket.mjs
import { execSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import readline from "node:readline/promises";

const fromArg = process.argv.find((a) => a.startsWith("--from="));
const startStep = fromArg ? Number(fromArg.split("=")[1]) : 1;

if (fs.existsSync(".env")) {
  process.loadEnvFile(".env");
}

async function runGroqDirect(name, roleFile, prompt) {
  console.log(`\n  → [${name}] calling Groq directly (openai/gpt-oss-120b)...`);
  const apiKey = process.env.GROQ_API_KEY?.trim();
  if (!apiKey) {
    throw new Error("Missing GROQ_API_KEY in .env or environment.");
  }

  const handbook = fs.readFileSync("AGENTS.md", "utf8");
  const roleSpec = fs.readFileSync(roleFile, "utf8");

  const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: "openai/gpt-oss-120b",
      temperature: 0.2,
      messages: [
        { role: "system", content: `${handbook}\n\n---\n\n${roleSpec}` },
        { role: "user", content: prompt },
      ],
    }),
  });

  if (!res.ok) {
    throw new Error(`Groq ${name} HTTP ${res.status}: ${await res.text()}`);
  }
  const data = await res.json();
  return data.choices[0].message.content.trim();
}

const ticketId = process.argv[2];
if (!ticketId) {
  console.error(
    "Usage: node scripts/run-ticket.mjs <github-issue-number> [--from=1..6]",
  );
  process.exit(1);
}

// Match these exact strings to `opencode models`
const MODELS = {
  planner: "groq/openai/gpt-oss-120b",
  coder: "vmlx/lmstudio-community/Qwen3.5-9B-MLX-4bit",
  testWriter: "vmlx/lmstudio-community/Qwen3.5-9B-MLX-4bit",
  approver: "groq/openai/gpt-oss-120b",
};

const ARTIFACT_DIR = path.join(".agent-artifacts", `ticket-${ticketId}`);
fs.mkdirSync(ARTIFACT_DIR, { recursive: true });

const ticketCachePath = path.join(ARTIFACT_DIR, "ticket.json");
const planPath = path.join(ARTIFACT_DIR, "plan.md");

const sh = (cmd) => execSync(cmd, { encoding: "utf8" }).trim();

function runSubAgent(name, model, roleFile, prompt) {
  console.log(`\n  → [${name}] running on ${model}...`);
  const handbook = fs.readFileSync("AGENTS.md", "utf8");
  const roleSpec = fs.readFileSync(roleFile, "utf8");
  const fullPrompt = `${handbook}\n\n---\n\n${roleSpec}\n\n---\n\n${prompt}`;

  const res = spawnSync("opencode", ["run", "-m", model, fullPrompt], {
    encoding: "utf8",
    stdio: ["ignore", "inherit", "pipe"],
  });
  if (res.error || res.status !== 0) {
    throw new Error(
      `${name} failed (${model})\n` +
        `status: ${res.status}\n` +
        `error: ${res.error?.message || "none"}\n` +
        `stderr: ${res.stderr || "empty"}`,
    );
  }
}

// 1. Intake Ticket
let issue;
let ticketText;
let branch = `agent/ticket-${ticketId}`;

if (startStep <= 1) {
  console.log(`\n[1/6] Fetching GitHub Issue #${ticketId}...`);
  issue = JSON.parse(sh(`gh issue view ${ticketId} --json title,body`));
  ticketText = `Issue #${ticketId}: ${issue.title}\n\n${issue.body}`;
  fs.writeFileSync(
    ticketCachePath,
    JSON.stringify({ issue, ticketText, branch }, null, 2),
  );

  sh("git checkout main && git pull --ff-only origin main");
  sh(`git checkout -B ${branch}`);
} else {
  console.log(`\n[1/6] Skipped (resuming from step ${startStep})`);
  if (fs.existsSync(ticketCachePath)) {
    const cached = JSON.parse(fs.readFileSync(ticketCachePath, "utf8"));
    issue = cached.issue;
    ticketText = cached.ticketText;
    branch = cached.branch || branch;
  } else {
    issue = JSON.parse(sh(`gh issue view ${ticketId} --json title,body`));
    ticketText = `Issue #${ticketId}: ${issue.title}\n\n${issue.body}`;
  }
}

// 2. Plan-Before-Code Phase
let plan;
if (startStep <= 2) {
  console.log("\n[2/6] Explore & Plan phase...");
  const repoFiles = sh("git ls-files");

  if (fs.existsSync(planPath)) {
    plan = fs.readFileSync(planPath, "utf8");
  } else {
    plan = await runGroqDirect(
      "Planner",
      "agents/planner.md",
      `Ticket:\n${ticketText}\n\nExisting files:\n${repoFiles}`,
    );
    fs.writeFileSync(planPath, plan);
  }
  console.log(
    `\n--- PROPOSED PLAN (${planPath}) ---\n${plan}\n-----------------------------------\n`,
  );

  // Human-in-the-loop Checkpoint
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });
  const answer = (
    await rl.question("Approve plan and proceed to coding? (y/N): ")
  )
    .trim()
    .toLowerCase();
  rl.close();
  if (answer !== "y" && answer !== "yes") {
    console.log(
      "Aborted by reviewer. Refine the ticket or plan.md and re-run.",
    );
    process.exit(0);
  }
} else {
  console.log(`\n[2/6] Skipped — loading cached ${planPath}`);
  plan = fs.existsSync(planPath) ? fs.readFileSync(planPath, "utf8") : "";
}

// 3. Implement (Coder Sub-Agent)
if (startStep <= 3) {
  console.log("\n[3/6] Implementation phase...");
  runSubAgent(
    "Coder",
    MODELS.coder,
    "agents/coder.md",
    `Ticket:\n${ticketText}\n\nApproved Plan:\n${plan}\n\nImplement strictly the src/ changes.`,
  );
} else {
  console.log(`\n[3/6] Skipped (using existing files on ${branch})`);
}

// 4. Author Tests (Test Writer Sub-Agent)
if (startStep <= 4) {
  console.log("\n[4/6] Test authoring phase...");
  const srcDiff = sh(
    "git diff -- src/ && git ls-files --others --exclude-standard src/",
  );
  runSubAgent(
    "Test Writer",
    MODELS.testWriter,
    "agents/test-writer.md",
    `Ticket:\n${ticketText}\n\nApproved Plan:\n${plan}\n\nCurrent src/ changes:\n${srcDiff}`,
  );
} else {
  console.log(`\n[4/6] Skipped (resuming from step ${startStep})`);
}

// 5. Evaluator-Optimizer Loop (Deterministic Tests + Independent Review)
console.log("\n[5/6] Verification & Review loop...");
let passed = false;
let testLog = "";
let review = {
  verdict: "REQUEST_CHANGES",
  summary: "Not reviewed",
  issues: [],
};

for (let attempt = 1; attempt <= 3; attempt++) {
  const testRes = spawnSync("npm", ["test"], { encoding: "utf8" });
  testLog = `${testRes.stdout}\n${testRes.stderr}`;
  fs.writeFileSync(path.join(ARTIFACT_DIR, "test.log"), testLog);

  if (testRes.status !== 0) {
    console.log(
      `  Tests FAILED (attempt ${attempt}/3). Sending feedback to Coder...`,
    );
    if (attempt === 3) break;
    runSubAgent(
      "Coder (Fix)",
      MODELS.coder,
      "agents/coder.md",
      `Tests failed against approved plan. Fix ONLY src/:\n\n${testLog.slice(-2500)}`,
    );
    continue;
  }

  passed = true;
  console.log(
    `  Tests PASSED (attempt ${attempt}/3). Running independent PR review...`,
  );

  const fullDiff = sh("git diff");
  const reviewRaw = await runGroqDirect(
    "PR Approver",
    "agents/pr-approver.md",
    `Ticket:\n${ticketText}\n\nApproved Plan:\n${plan}\n\nDiff:\n${fullDiff}\n\nTest Output:\n${testLog.slice(-1500)}`,
  );

  try {
    const match = reviewRaw.match(/\{[\s\S]*\}/);
    review = JSON.parse(match ? match[0] : reviewRaw);
  } catch {
    review = {
      verdict: "REQUEST_CHANGES",
      summary: reviewRaw,
      issues: ["Non-JSON review output"],
    };
  }
  fs.writeFileSync(
    path.join(ARTIFACT_DIR, "review.json"),
    JSON.stringify(review, null, 2),
  );

  if (review.verdict === "APPROVE") {
    console.log("  PR Approver: APPROVE");
    break;
  }

  console.log(`  PR Approver: REQUEST_CHANGES (${attempt}/3)`);
  if (attempt < 3) {
    runSubAgent(
      "Coder (Address Review)",
      MODELS.coder,
      "agents/coder.md",
      `PR Approver requested changes:\n${JSON.stringify(review, null, 2)}\n\nFix src/ to resolve these issues.`,
    );
  }
}

// 6. Publish PR
console.log("\n[6/6] Opening GitHub Pull Request...");
const prBody = [
  `Fixes #${ticketId}`,
  "",
  `### Plan Summary`,
  `<details><summary>Approved Plan (plan.md)</summary>\n\n${plan}\n</details>`,
  "",
  `### Independent Review: \`${review.verdict}\``,
  review.summary,
  review.issues?.length
    ? `\n**Issues:**\n${review.issues.map((i) => `- ${i}`).join("\n")}`
    : "",
  "",
  `### Deterministic Tests: ${passed ? "PASS" : "FAIL"}`,
  "<details><summary>Test Log</summary>\n\n```text",
  testLog.slice(-2000),
  "```\n</details>",
].join("\n");

const prBodyPath = path.join(ARTIFACT_DIR, "pr-body.md");
fs.writeFileSync(prBodyPath, prBody);

sh("git add src/ tests/");
sh(`git commit -m "feat: resolve #${ticketId}"`);
sh(`git push -u origin ${branch}`);

const draftFlag = passed && review.verdict === "APPROVE" ? "" : "--draft";
const prTitle = issue?.title
  ? `feat: ${issue.title} (#${ticketId})`
  : `feat: resolve #${ticketId}`;
const prUrl = sh(
  `gh pr create ${draftFlag} --title "${prTitle.replaceAll('"', '\\"')}" --body-file ${prBodyPath} --base main`,
);
console.log(`\nDone! PR created: ${prUrl}`);
