import { describe, expect, it } from "vitest";
import { parseEnv as parse } from "@/lib/env";

const DATABASE_URL = "postgres://user:secret@localhost:5432/app";
const parseEnv = (source: Record<string, string | undefined>) => parse({ DATABASE_URL, ...source });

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

  it("provides a local default for storage", () => {
    expect(parseEnv({ APP_URL: "http://localhost:3000" }).STORAGE_LOCAL_DIR).toBe("./data/uploads");
  });

  it.each([
    DATABASE_URL,
    "postgresql://user:secret@127.0.0.1/app?sslmode=disable",
    "postgresql://user:secret@db.example/app?sslmode=require",
    "postgres://user:secret@db.example/app?sslmode=verify-full&channel_binding=require",
  ])("accepts the database address %s", (url) => {
    expect(parseEnv({ APP_URL: "http://localhost:3000", DATABASE_URL: url }).DATABASE_URL).toBe(url);
  });

  it.each([
    ["a missing address", undefined, "is required"],
    ["an empty address", "", "must be a PostgreSQL address"],
    ["the old SQLite address", "file:./data/scan2view.db", "must be a PostgreSQL address"],
    ["a remote host without TLS", "postgres://u:secret@db.example/app", "must include sslmode"],
    ["TLS turned off", "postgres://u:secret@db.example/app?sslmode=disable", "must include sslmode"],
    ["unverified TLS", "postgres://u:secret@db.example/app?sslmode=no-verify", "must include sslmode"],
    ["a localhost lookalike", "postgres://u:secret@localhost.evil.example/app", "must include sslmode"],
  ])("rejects %s", (_label, url, message) => {
    const attempt = () => parseEnv({ APP_URL: "http://localhost:3000", DATABASE_URL: url });
    expect(attempt).toThrow(`DATABASE_URL ${message}`);
    expect(attempt).not.toThrow("secret");
  });

  const s3 = {
    APP_URL: "http://localhost:3000",
    STORAGE_DRIVER: "s3",
    S3_BUCKET: "scan2view",
    S3_REGION: "auto",
    S3_ENDPOINT: "https://account.r2.cloudflarestorage.com",
    S3_ACCESS_KEY_ID: "id",
    S3_SECRET_ACCESS_KEY: "hunter2",
  };

  it("stores files locally unless S3 is selected", () => {
    for (const STORAGE_DRIVER of [undefined, "", "local"]) {
      expect(parseEnv({ ...s3, STORAGE_DRIVER })).toMatchObject({ STORAGE_DRIVER: "local", s3: null });
    }
    expect(parseEnv(s3).s3).toMatchObject({ S3_BUCKET: "scan2view", S3_REGION: "auto" });
    expect(parseEnv({ ...s3, S3_ENDPOINT: "" }).s3?.S3_ENDPOINT).toBeUndefined();
  });

  it("names every missing S3 setting at once, together with other problems", () => {
    const attempt = () => parseEnv({ STORAGE_DRIVER: "s3", S3_SECRET_ACCESS_KEY: "" });
    for (const name of ["APP_URL", "S3_BUCKET", "S3_REGION", "S3_ACCESS_KEY_ID", "S3_SECRET_ACCESS_KEY"]) {
      expect(attempt).toThrow(`${name} is required`);
    }
  });

  it.each([
    ["STORAGE_DRIVER", "S3"],
    ["S3_BUCKET", "Not A Bucket"],
    ["S3_ENDPOINT", "http://account.r2.cloudflarestorage.com"],
    ["S3_ENDPOINT", "https://account.r2.cloudflarestorage.com/scan2view"],
  ])("rejects %s=%s", (name, value) => {
    const attempt = () => parseEnv({ ...s3, [name]: value });
    expect(attempt).toThrow(name);
    expect(attempt).not.toThrow("hunter2");
  });

  it("provides safe defaults for rate limiting and cleanup, also when left blank", () => {
    const defaults = {
      UPLOAD_RATE_LIMIT_MAX: 20,
      UPLOAD_RATE_LIMIT_WINDOW_SECONDS: 3600,
      DOWNLOAD_RATE_LIMIT_MAX: 300,
      DOWNLOAD_RATE_LIMIT_WINDOW_SECONDS: 3600,
    };
    const blank = {
      UPLOAD_RATE_LIMIT_MAX: "",
      UPLOAD_RATE_LIMIT_WINDOW_SECONDS: "",
      DOWNLOAD_RATE_LIMIT_MAX: "",
      DOWNLOAD_RATE_LIMIT_WINDOW_SECONDS: "",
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
    ["DOWNLOAD_RATE_LIMIT_MAX", "0"],
    ["DOWNLOAD_RATE_LIMIT_WINDOW_SECONDS", "86401"],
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
