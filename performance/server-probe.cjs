// Loaded into the API process with "node --require". It observes the unchanged application from inside:
// processing time of each request, event loop, CPU, garbage collection and memory. A second port is used
// to read the values before and after a measurement, never during it.
const { subscribe } = require('node:diagnostics_channel');
const http = require('node:http');
const { Session } = require('node:inspector');
const { monitorEventLoopDelay, performance, PerformanceObserver } = require('node:perf_hooks');

const port = Number(process.env.PERF_PROBE_PORT);
const started = new WeakMap();
const loopDelay = monitorEventLoopDelay({ resolution: 10 });
loopDelay.enable();
let searches, bookings, gc, cpu, loop, since;

function reset() {
  searches = [];
  bookings = [];
  gc = 0;
  cpu = process.cpuUsage();
  loop = performance.eventLoopUtilization();
  since = performance.now();
  loopDelay.reset();
}
reset();

new PerformanceObserver((list) => {
  for (const entry of list.getEntries()) gc += entry.duration;
}).observe({ entryTypes: ['gc'] });

subscribe('http.server.request.start', ({ request }) => started.set(request, performance.now()));
subscribe('http.server.response.finish', ({ request }) => {
  if (request.socket.localPort === port) return;
  const time = performance.now() - started.get(request);
  (/^\/booking\/\d+$/.test(request.originalUrl ?? request.url) ? bookings : searches).push(time);
});

function percentile(values, percent) {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted.length ? sorted[Math.ceil((percent / 100) * sorted.length) - 1] : null;
}

function snapshot() {
  const seconds = (performance.now() - since) / 1000;
  const { user, system } = process.cpuUsage(cpu);
  return {
    searchP95: percentile(searches, 95),
    bookingP95: percentile(bookings, 95),
    utilization: performance.eventLoopUtilization(loop).utilization,
    loopDelayP99: loopDelay.percentile(99) / 1e6,
    cpuPercent: (user + system) / 1e4 / seconds,
    gcPercent: gc / 10 / seconds,
    heapMB: process.memoryUsage().heapUsed / 1024 ** 2,
    rssMB: process.memoryUsage().rss / 1024 ** 2,
    nodeVersion: process.version,
  };
}

const session = new Session();
session.connect();
const inspect = (method) => new Promise((resolve, reject) => session.post(method, (error, result) => (error ? reject(error) : resolve(result))));

const actions = {
  '/reset': async () => reset(),
  '/snapshot': async () => snapshot(),
  '/profile/start': async () => { await inspect('Profiler.enable'); await inspect('Profiler.start'); },
  '/profile/stop': async () => (await inspect('Profiler.stop')).profile,
};
http.createServer((request, response) => {
  actions[request.url]().then(
    (result) => response.end(JSON.stringify(result ?? null)),
    (error) => response.writeHead(500).end(String(error)),
  );
}).listen(port, '127.0.0.1').unref();
