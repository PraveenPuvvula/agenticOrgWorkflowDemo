// scripts/run-ticket.mjs
import { execSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import readline from "node:readline/promises";

const ticketId = process.argv[2];
if (!ticketId) {
  console.error("Usage: node scripts/run-ticket.mjs <github-issue-number>");
  process.exit(1);
}

// Match these exact strings to `opencode models`
const MODELS = {
  planner: "groq/openai/gpt-oss-120b",
  coder: "vmlx/qwen-3.5-9b",
  testWriter: "vmlx/gemma-4-12b",
  approver: "groq/openai/gpt-oss-120b",
};

const ARTIFACT_DIR = `.agent-artifacts/ticket-${ticketId}`;
fs.mkdirSync(ARTIFACT_DIR, { recursive: true });

const sh = (cmd) => execSync(cmd, { encoding: "utf8" }).trim();

function runSubAgent(name, model, roleFile, prompt) {
  console.log(`\n  → [${name}] running on ${model}...`);
  const handbook = fs.readFileSync("AGENTS.md", "utf8");
  const roleSpec = fs.readFileSync(roleFile, "utf8");
  const fullPrompt = `${handbook}\n\n---\n\n${roleSpec}\n\n---\n\n${prompt}`;

  const res = spawnSync("opencode", ["run", "-m", model, fullPrompt], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  });
  if (res.status !== 0) {
    throw new Error(`${name} failed (${model}): ${res.stderr}`);
  }
  return res.stdout.trim();
}

// 1. Intake Ticket
console.log(`\n[1/6] Fetching GitHub Issue #${ticketId}...`);
const issue = JSON.parse(sh(`gh issue view ${ticketId} --json title,body`));
const ticketText = `Issue #${ticketId}: ${issue.title}\n\n${issue.body}`;
const branch = `agent/ticket-${ticketId}`;

sh("git checkout main && git pull --ff-only origin main");
sh(`git checkout -B ${branch}`);

// 2. Plan-Before-Code Phase
console.log("\n[2/6] Explore & Plan phase...");
const repoFiles = sh("git ls-files");
const plan = runSubAgent(
  "Planner",
  MODELS.planner,
  "agents/planner.md",
  `Ticket:\n${ticketText}\n\nExisting files:\n${repoFiles}`,
);
const planPath = path.join(ARTIFACT_DIR, "plan.md");
fs.writeFileSync(planPath, plan);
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
  console.log("Aborted by reviewer. Refine the ticket or plan.md and re-run.");
  process.exit(0);
}

// 3. Implement (Coder Sub-Agent)
console.log("\n[3/6] Implementation phase...");
runSubAgent(
  "Coder",
  MODELS.coder,
  "agents/coder.md",
  `Ticket:\n${ticketText}\n\nApproved Plan:\n${plan}\n\nImplement strictly the src/ changes.`,
);

// 4. Author Tests (Test Writer Sub-Agent)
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
  const reviewRaw = runSubAgent(
    "PR Approver",
    MODELS.approver,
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
const prUrl = sh(
  `gh pr create ${draftFlag} --title "feat: ${issue.title} (#${ticketId})" --body-file ${prBodyPath} --base main`,
);
console.log(`\nDone! PR created: ${prUrl}`);
