// Raw MCP (JSON-RPC 2.0 over stdio) probe of `claude mcp serve` — the server Codex would mount via
// ~/.codex/config.toml:  [mcp_servers.claude] command = "claude"  args = ["mcp", "serve"]
// No SDK install needed: newline-delimited JSON-RPC per MCP stdio transport.
import { spawn } from "node:child_process";
const srv = spawn("claude", ["mcp", "serve"], { stdio: ["pipe", "pipe", "inherit"] });
let buf = "", pending = new Map(), id = 0;
srv.stdout.on("data", (d) => { buf += d; let i; while ((i = buf.indexOf("\n")) > -1) { const l = buf.slice(0, i); buf = buf.slice(i + 1); if (!l.trim()) continue; const m = JSON.parse(l); pending.get(m.id)?.(m); } });
const rpc = (method, params) => new Promise((res) => { const n = ++id; pending.set(n, res); srv.stdin.write(JSON.stringify({ jsonrpc: "2.0", id: n, method, params }) + "\n"); });
const init = await rpc("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "nex-r19c-probe", version: "0.1.0" } });
srv.stdin.write(JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }) + "\n");
const tools = await rpc("tools/list", {});
console.log(JSON.stringify({ serverInfo: init.result?.serverInfo, protocolVersion: init.result?.protocolVersion, toolCount: tools.result?.tools?.length, tools: tools.result?.tools?.map((t) => t.name) }, null, 2));
srv.kill();
