import { type ChildProcess, spawn } from "node:child_process";
import { once } from "node:events";
import { createServer } from "node:net";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, expect, it } from "vitest";

let server: ChildProcess;
let origin: string;

async function findFreePort(): Promise<number> {
  const probe = createServer().listen(0, "127.0.0.1");
  await once(probe, "listening");
  const { port } = probe.address() as AddressInfo;
  probe.close();
  await once(probe, "close");
  return port;
}

beforeAll(async () => {
  const port = await findFreePort();
  origin = `http://localhost:${port}`;
  // These take priority over .env files. The pages under test use neither the
  // database nor storage, so nothing listens at this database address.
  const env = {
    ...process.env,
    NODE_ENV: "production" as const,
    APP_URL: origin,
    DATABASE_URL: "postgres://unused:unused@localhost:1/unused",
    STORAGE_DRIVER: "local",
  };
  server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", `${port}`], {
    env,
  });
  let output = "";
  server.stdout?.on("data", (chunk) => (output += chunk));
  server.stderr?.on("data", (chunk) => (output += chunk));

  while (!(await fetch(origin).then(() => true, () => false))) {
    if (server.exitCode !== null) {
      throw new Error(`The server did not start. Run "npm run build" first.\n${output}`);
    }
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
});

afterAll(() => void server?.kill());

it.each(["/privacy", "/terms"])("%s returns 200 with the draft banner and footer links", async (path) => {
  const response = await fetch(origin + path);
  expect(response.status).toBe(200);
  const html = await response.text();
  expect(html).toContain("Draft. Must be reviewed by a lawyer before launch.");
  expect(html).toContain('href="/privacy"');
  expect(html).toContain('href="/terms"');
});
