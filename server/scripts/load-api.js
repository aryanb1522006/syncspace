import { performance } from 'node:perf_hooks';
import { versions, platform, arch } from 'node:process';

const baseUrl = new URL(process.env.API_BASE_URL ?? 'http://127.0.0.1:4000/api');
if (!['http:', 'https:'].includes(baseUrl.protocol)
  || !['127.0.0.1', 'localhost', '[::1]'].includes(baseUrl.hostname)
  || baseUrl.username || baseUrl.password || baseUrl.search || baseUrl.hash
  || !/^\/api\/?$/.test(baseUrl.pathname)) {
  throw new Error('Use the /api base URL of a disposable local SyncSpace deployment.');
}

const endpoints = ['/health/ready', '/projects', '/recommendations/projects'];
const scenarios = [{ concurrency: 1, requests: 60 }, { concurrency: 4, requests: 120 }, { concurrency: 8, requests: 240 }];

async function call(path, options = {}) {
  return fetch(new URL(baseUrl.pathname.replace(/\/$/, '') + path, baseUrl.origin), {
    redirect: 'error', signal: AbortSignal.timeout(10_000), ...options
  });
}

const login = await call('/auth/login', {
  method: 'POST', headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    email: process.env.LOAD_TEST_EMAIL ?? 'isha@northstar.edu',
    password: process.env.LOAD_TEST_PASSWORD ?? 'demo1234'
  })
});
if (!login.ok) throw new Error('Local fixture login failed with HTTP ' + login.status);
const { token } = await login.json();
const headers = { Authorization: 'Bearer ' + token };

for (const path of endpoints) {
  const warmup = await call(path, { headers });
  if (!warmup.ok) throw new Error(path + ' warm-up returned HTTP ' + warmup.status);
  const body = await warmup.json();
  if (path === '/recommendations/projects' && !body.recommendations?.length) {
    throw new Error('Seed eligible projects before measuring recommendation requests.');
  }
}

function summarize(samples) {
  const durations = samples.map(({ ms }) => ms).sort((a, b) => a - b);
  const percentile = (p) => Number(durations[Math.ceil(p * durations.length) - 1].toFixed(2));
  const statuses = {};
  for (const { status } of samples) statuses[status] = (statuses[status] ?? 0) + 1;
  return {
    requests: samples.length, p50Ms: percentile(0.5), p95Ms: percentile(0.95), p99Ms: percentile(0.99),
    rateLimited: statuses[429] ?? 0,
    errors: samples.filter(({ status }) => status !== 200 && status !== 429).length, statuses
  };
}

async function measure({ concurrency, requests }) {
  const samples = [];
  let next = 0;
  const start = performance.now();
  await Promise.all(Array.from({ length: concurrency }, async () => {
    while (next < requests) {
      const path = endpoints[next++ % endpoints.length];
      const requestStart = performance.now();
      let status;
      try {
        const response = await call(path, { headers });
        await response.arrayBuffer(); // Include receipt of the whole response.
        status = response.status;
      } catch {
        status = 'network_error';
      }
      samples.push({ path, status, ms: performance.now() - requestStart });
    }
  }));
  const seconds = (performance.now() - start) / 1000;
  return {
    concurrency, ...summarize(samples), requestsPerSecond: Number((requests / seconds).toFixed(2)),
    routes: Object.fromEntries(endpoints.map((path) => [path, summarize(samples.filter((sample) => sample.path === path))]))
  };
}

const results = [];
for (const scenario of scenarios) results.push(await measure(scenario));
console.log(JSON.stringify({
  scope: 'local, seeded database, warm-up excluded',
  measuredAt: new Date().toISOString(), runtime: 'Node ' + versions.node + ' ' + platform + '/' + arch,
  results
}, null, 2));
if (results.some(({ errors }) => errors > 0)) process.exitCode = 1;
