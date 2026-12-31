import { expect, it } from "vitest";
import { readTestBucket } from "@/lib/testing/integration-target";

const complete = {
  TEST_S3_BUCKET: "scan2view-test",
  TEST_S3_REGION: "auto",
  TEST_S3_ENDPOINT: "https://account.r2.cloudflarestorage.com",
  TEST_S3_ACCESS_KEY_ID: "id",
  TEST_S3_SECRET_ACCESS_KEY: "hunter2",
};

it("returns null when nothing is configured, even if the app has a bucket", () => {
  expect(readTestBucket({}, {})).toBeNull();
  expect(readTestBucket({ TEST_S3_BUCKET: "", S3_BUCKET: "live" }, { S3_BUCKET: "live" })).toBeNull();
});

it("accepts a separate test bucket", () => {
  expect(readTestBucket(complete, { S3_BUCKET: "scan2view" })?.S3_BUCKET).toBe("scan2view-test");
});

it.each(["scan2view", "scan2view-test-2", "test", "test-scan2view"])("refuses %s", (bucket) => {
  expect(() => readTestBucket({ ...complete, TEST_S3_BUCKET: bucket }, {})).toThrow("-test");
});

it("refuses the app's own bucket", () => {
  expect(() => readTestBucket(complete, { S3_BUCKET: "scan2view-test" })).toThrow("own bucket");
});

it("fails instead of skipping when settings are incomplete, without leaking them", () => {
  const attempt = () => readTestBucket({ ...complete, TEST_S3_REGION: "" }, {});
  expect(attempt).toThrow("TEST_S3_REGION is required");
  expect(attempt).not.toThrow("hunter2");
});
