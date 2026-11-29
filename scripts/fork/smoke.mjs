const [port = "9333", watchSeconds = "40", productName = "Ardia Lite"] = process.argv.slice(2);
const deadline = Date.now() + 90_000;

async function shellTarget() {
  while (Date.now() < deadline) {
    try {
      const targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
      const shell = targets.find((target) => target.type === "page" && target.url.startsWith("chrome://ardia"));
      if (shell) return shell;
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error(`smoke: no chrome://ardia page on port ${port} within 90 s`);
}

const shell = await shellTarget();
const socket = new WebSocket(shell.webSocketDebuggerUrl);
await new Promise((resolve, reject) => {
  socket.onopen = resolve;
  socket.onerror = () => reject(new Error("smoke: the shell's debugger socket did not open"));
});
let lastId = 0;
const pending = new Map();
const upstream = [];
socket.onmessage = ({ data }) => {
  const message = JSON.parse(data);
  if (message.id && pending.has(message.id)) {
    pending.get(message.id)(message);
    pending.delete(message.id);
  } else if (message.method === "Network.requestWillBeSent" && /(^|\.)ardia\.dev$/.test(new URL(message.params.request.url).hostname)) {
    upstream.push(message.params.request.url);
  }
};
const send = (method, params = {}) => new Promise((resolve) => {
  const id = ++lastId;
  pending.set(id, resolve);
  socket.send(JSON.stringify({ id, method, params }));
});
const evaluate = async (expression) => (await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true })).result?.result?.value;

await send("Network.enable");
let title = await evaluate("document.title");
while (title !== productName && Date.now() < deadline) {
  await new Promise((resolve) => setTimeout(resolve, 500));
  title = await evaluate("document.title");
}
await new Promise((resolve) => setTimeout(resolve, Number(watchSeconds) * 1000));
const resources = await evaluate("performance.getEntriesByType('resource').map((entry) => entry.name).filter((name) => /\\/\\/([^/]+\\.)?ardia\\.dev\\//.test(name))");
socket.close();

const problems = [];
if (title !== productName) problems.push(`the window title is '${title}', not '${productName}'`);
if (upstream.length) problems.push(`it called ardia.dev: ${upstream.join(", ")}`);
if (resources?.length) problems.push(`it loaded from ardia.dev: ${resources.join(", ")}`);
if (problems.length) {
  console.error(`smoke: ${problems.join("; ")}`);
  process.exit(1);
}
console.log(`smoke: '${title}' is up and made no ardia.dev request in ${watchSeconds} s`);
