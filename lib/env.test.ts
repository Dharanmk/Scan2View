import { describe, expect, it } from "vitest";
import { parseEnv } from "@/lib/env";

describe("parseEnv", () => {
  it.each([
    "https://scan2view.example",
    "https://scan2view.example:8443",
    "http://localhost:3000",
    "http://127.0.0.1:3000",
  ])("accepts %s", (APP_URL) => {
    expect(parseEnv({ APP_URL }).APP_URL).toBe(APP_URL);
  });

  it.each([
    ["a missing value", undefined, "is required"],
    ["an empty value", "", "must be an origin"],
    ["a non-URL", "scan2view", "must be an origin"],
    ["a trailing slash", "https://scan2view.example/", "must be an origin"],
    ["a path", "https://scan2view.example/app", "must be an origin"],
    ["plain http on a public host", "http://scan2view.example", "must use https"],
    ["a localhost lookalike", "http://localhost.evil.example", "must use https"],
    ["a non-web protocol", "ftp://scan2view.example", "must use https"],
  ])("rejects %s", (_label, APP_URL, message) => {
    expect(() => parseEnv({ APP_URL })).toThrow(`APP_URL ${message}`);
  });

  it("provides local defaults for the database and storage", () => {
    expect(parseEnv({ APP_URL: "http://localhost:3000" })).toMatchObject({
      DATABASE_URL: "file:./data/scan2view.db",
      STORAGE_LOCAL_DIR: "./data/uploads",
    });
  });

  it("provides safe defaults for rate limiting and cleanup, also when left blank", () => {
    const defaults = { UPLOAD_RATE_LIMIT_MAX: 20, UPLOAD_RATE_LIMIT_WINDOW_SECONDS: 3600 };
    const blank = {
      UPLOAD_RATE_LIMIT_MAX: "",
      UPLOAD_RATE_LIMIT_WINDOW_SECONDS: "",
      TRUSTED_CLIENT_IP_HEADER: "",
      CLEANUP_TOKEN: "",
    };
    for (const extra of [{}, blank]) {
      const env = parseEnv({ APP_URL: "http://localhost:3000", ...extra });
      expect(env).toMatchObject(defaults);
      expect(env.TRUSTED_CLIENT_IP_HEADER).toBeUndefined();
      expect(env.CLEANUP_TOKEN).toBeUndefined();
    }
  });

  it.each([
    ["UPLOAD_RATE_LIMIT_MAX", "0"],
    ["UPLOAD_RATE_LIMIT_MAX", "lots"],
    ["UPLOAD_RATE_LIMIT_WINDOW_SECONDS", "1.5"],
    ["TRUSTED_CLIENT_IP_HEADER", "X-Forwarded-For"],
    ["TRUSTED_CLIENT_IP_HEADER", "a, b"],
    ["CLEANUP_TOKEN", "too-short"],
  ])("rejects %s=%s", (name, value) => {
    expect(() => parseEnv({ APP_URL: "http://localhost:3000", [name]: value })).toThrow(name);
  });

  it("does not leak the rejected value", () => {
    expect(() => parseEnv({ APP_URL: "hunter2" })).toThrow(
      expect.objectContaining({ message: expect.not.stringContaining("hunter2") }),
    );
  });
});
