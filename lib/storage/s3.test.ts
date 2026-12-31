import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import {
  DeleteObjectCommand,
  GetObjectCommand,
  NoSuchBucket,
  NoSuchKey,
  PutObjectCommand,
  type S3Client,
  S3ServiceException,
} from "@aws-sdk/client-s3";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { S3Settings } from "@/lib/env";
import { createS3Storage } from "@/lib/storage/s3";

const KEY = "abcdefghijklmnopqrstuv";
const LOCATION = { Bucket: "files-test", Key: KEY };
const content = new TextEncoder().encode("hello");
const settings: S3Settings = {
  S3_BUCKET: "files-test",
  S3_REGION: "auto",
  S3_ENDPOINT: undefined,
  S3_ACCESS_KEY_ID: "key-id",
  S3_SECRET_ACCESS_KEY: "secret",
};

const serviceError = (httpStatusCode: number, attempts = 1) =>
  new S3ServiceException({
    name: "Refused",
    $fault: "client",
    $metadata: { httpStatusCode, attempts },
  });
const missing = { message: "missing", $metadata: { httpStatusCode: 404 } };

describe("with a mocked client", () => {
  const send = vi.fn();
  const storage = createS3Storage(settings, { send } as unknown as S3Client);
  const commands = () => send.mock.calls.map(([command]) => command);
  afterEach(() => void send.mockReset());

  it("stores a file without overwriting, and without making it public", async () => {
    send.mockResolvedValue({});
    await storage.put(KEY, content);
    expect(commands()).toHaveLength(1);
    expect(commands()[0]).toBeInstanceOf(PutObjectCommand);
    expect(commands()[0].input).toEqual({
      ...LOCATION,
      Body: content,
      ContentLength: 5,
      IfNoneMatch: "*",
    });
  });

  it("reports an existing object and leaves it alone", async () => {
    const error = serviceError(412);
    send.mockRejectedValue(error);
    await expect(storage.put(KEY, content)).rejects.toBe(error);
    expect(commands()).toHaveLength(1);
  });

  it("succeeds when only the response of an earlier attempt was lost", async () => {
    send.mockRejectedValue(serviceError(412, 2));
    await expect(storage.put(KEY, content)).resolves.toBeUndefined();
    expect(commands()).toHaveLength(1);
  });

  it.each([
    ["works", () => Promise.resolve({})],
    ["fails too", () => Promise.reject(new Error("still down"))],
  ])("removes a failed upload and reports the first error when that %s", async (_label, cleanUp) => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const error = serviceError(500, 3);
    send.mockRejectedValueOnce(error).mockImplementationOnce(cleanUp);
    await expect(storage.put(KEY, content)).rejects.toBe(error);
    expect(commands()[1]).toBeInstanceOf(DeleteObjectCommand);
    expect(commands()[1].input).toEqual(LOCATION);
    log.mockRestore();
  });

  it("reads a file as a stream", async () => {
    const stream = new Response("hello").body;
    send.mockResolvedValue({ Body: { transformToWebStream: () => stream } });
    expect(await storage.get(KEY)).toBe(stream);
    expect(commands()[0]).toBeInstanceOf(GetObjectCommand);
    expect(commands()[0].input).toEqual(LOCATION);
  });

  it("returns null only for a missing object", async () => {
    send.mockRejectedValueOnce(new NoSuchKey(missing));
    expect(await storage.get(KEY)).toBeNull();
    for (const error of [new NoSuchBucket(missing), serviceError(403), new Error("offline")]) {
      send.mockRejectedValueOnce(error);
      await expect(storage.get(KEY)).rejects.toBe(error);
    }
  });

  it("deletes a file, and reports a failure so that cleanup tries again", async () => {
    send.mockResolvedValueOnce({});
    await storage.delete(KEY);
    expect(commands()[0]).toBeInstanceOf(DeleteObjectCommand);
    expect(commands()[0].input).toEqual(LOCATION);
    const error = serviceError(503);
    send.mockRejectedValueOnce(error);
    await expect(storage.delete(KEY)).rejects.toBe(error);
  });
});

describe("with the real client and a local server", () => {
  async function withServer(
    answer: (request: IncomingMessage, response: ServerResponse) => void,
    run: (storage: ReturnType<typeof createS3Storage>) => Promise<void>,
  ) {
    const server = createServer((request, response) => {
      request.resume().on("end", () => answer(request, response));
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const { port } = server.address() as AddressInfo;
    try {
      await run(createS3Storage({ ...settings, S3_ENDPOINT: `http://127.0.0.1:${port}` }));
    } finally {
      server.closeAllConnections();
      server.close();
    }
  }

  it("sends no headers that R2 does not document", async () => {
    const requests: IncomingMessage[] = [];
    await withServer(
      (request, response) => {
        requests.push(request);
        response.end();
      },
      async (storage) => {
        await storage.put(KEY, content);
        await (await storage.get(KEY))?.cancel();
        await storage.delete(KEY);
      },
    );
    expect(requests.map(({ method }) => method)).toEqual(["PUT", "GET", "DELETE"]);
    for (const { url, headers } of requests) {
      expect(url).toMatch(`/files-test/${KEY}?`);
      const names = Object.keys(headers).join(" ");
      expect(names).not.toMatch(/checksum|acl|trailer|transfer-encoding/);
      expect(headers["x-amz-content-sha256"]).toMatch(/^[0-9a-f]{64}$/);
    }
    expect(requests[0]?.headers).toMatchObject({ "if-none-match": "*", "content-length": "5" });
  });

  it("closes the connection when a download is abandoned", async () => {
    const closed = Promise.withResolvers<void>();
    await withServer(
      (_request, response) => {
        response.on("close", closed.resolve);
        response.writeHead(200, { "Content-Length": "1000000" }).write("start");
      },
      async (storage) => {
        const stream = await storage.get(KEY);
        await stream?.cancel();
        await closed.promise;
      },
    );
  });
});
