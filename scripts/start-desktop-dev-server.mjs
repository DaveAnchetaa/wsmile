import { spawn } from "node:child_process";
import { createConnection } from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";

const devUrl = "http://localhost:3000";
const port = 3000;
const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const portIsOpen = await new Promise((resolve) => {
  const socket = createConnection({ host: "127.0.0.1", port });
  socket.setTimeout(1000);
  socket.once("connect", () => {
    socket.destroy();
    resolve(true);
  });
  socket.once("error", () => resolve(false));
  socket.once("timeout", () => {
    socket.destroy();
    resolve(false);
  });
});

if (portIsOpen) {
  console.log(`Reusing the Next.js server at ${devUrl}`);
  process.exit(0);
}

const nextCli = path.join(projectRoot, "node_modules", "next", "dist", "bin", "next");
const server = spawn(process.execPath, [nextCli, "dev", "--port", String(port)], {
  cwd: projectRoot,
  stdio: "inherit",
});

server.on("error", (error) => {
  console.error("Unable to start the Next.js dev server:", error);
  process.exit(1);
});

server.on("exit", (code) => {
  process.exit(code ?? 1);
});

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => server.kill(signal));
}
