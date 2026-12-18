import { cp, mkdir, rm } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const runtimeDir = path.join(root, "src-tauri", "runtime");

await rm(runtimeDir, { recursive: true, force: true });
await mkdir(runtimeDir, { recursive: true });
await cp(path.join(root, ".next", "standalone"), runtimeDir, { recursive: true, dereference: true });
await cp(path.join(root, "public"), path.join(runtimeDir, "public"), { recursive: true });
await cp(path.join(root, ".next", "static"), path.join(runtimeDir, ".next", "static"), { recursive: true });
await cp(path.join(root, ".env.example"), path.join(runtimeDir, ".env.example"));

for (const envFile of [".env", ".env.local", ".env.production", ".env.production.local"]) {
  await rm(path.join(runtimeDir, envFile), { force: true });
}

const nodeName = `node${path.extname(process.execPath)}`;
await cp(process.execPath, path.join(runtimeDir, nodeName));
console.log(`Prepared desktop server and ${nodeName} in src-tauri/runtime`);
