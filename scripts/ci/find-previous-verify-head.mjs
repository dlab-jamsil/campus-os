// 같은 PR에서 verify job이 성공한 가장 최근 run의 head SHA를 찾는다(현재 head 제외).
// 찾지 못하거나 API가 실패하면 빈 줄을 출력하고 성공 종료한다. 호출 측은 전체 검증으로 간다.
//
// 필요한 env: GITHUB_TOKEN, GITHUB_REPOSITORY, GITHUB_API_URL, PR_NUMBER, HEAD_REF, HEAD_SHA, WORKFLOW_FILE
const env = process.env;
const api = env.GITHUB_API_URL || "https://api.github.com";
const repo = env.GITHUB_REPOSITORY;
const prNumber = Number(env.PR_NUMBER);
const headSha = env.HEAD_SHA;
const headRef = env.HEAD_REF;
const workflowFile = env.WORKFLOW_FILE || "ci.yml";
const jobName = env.VERIFY_JOB_NAME || "verify";

async function get(path) {
  const response = await fetch(`${api}${path}`, {
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${env.GITHUB_TOKEN}`,
      "X-GitHub-Api-Version": "2022-11-28",
    },
  });
  if (!response.ok) throw new Error(`GET ${path} -> ${response.status}`);
  return response.json();
}

async function findPreviousHead() {
  if (!repo || !prNumber || !headSha || !headRef || !env.GITHUB_TOKEN) return "";
  const query = new URLSearchParams({ event: "pull_request", branch: headRef, per_page: "50" });
  const { workflow_runs: runs = [] } = await get(
    `/repos/${repo}/actions/workflows/${encodeURIComponent(workflowFile)}/runs?${query}`,
  );
  const candidates = runs
    .filter((run) => run.head_sha !== headSha)
    .filter((run) => run.head_repository?.full_name === repo)
    .filter((run) => run.pull_requests?.some((pr) => pr.number === prNumber))
    .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));

  for (const run of candidates.slice(0, 20)) {
    const { jobs = [] } = await get(`/repos/${repo}/actions/runs/${run.id}/jobs?per_page=50`);
    if (jobs.some((job) => job.name === jobName && job.conclusion === "success")) {
      console.error(`previous verify success: run ${run.html_url} head ${run.head_sha}`);
      return run.head_sha;
    }
  }
  return "";
}

try {
  console.log(await findPreviousHead());
} catch (error) {
  console.error(`previous verify lookup failed: ${error.message}`);
  console.log("");
}
