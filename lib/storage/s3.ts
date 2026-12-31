import {
  DeleteObjectCommand,
  GetObjectCommand,
  NoSuchKey,
  PutObjectCommand,
  S3Client,
  S3ServiceException,
} from "@aws-sdk/client-s3";
import type { S3Settings } from "@/lib/env";
import type { StorageAdapter } from "@/lib/storage/types";

/** Each running download holds one. The SDK's default of 50 is too few. */
const MAX_CONNECTIONS = 256;

export function createS3Client(settings: S3Settings): S3Client {
  return new S3Client({
    region: settings.S3_REGION,
    endpoint: settings.S3_ENDPOINT,
    // Keeps the bucket out of the host name, which every S3-compatible service accepts.
    forcePathStyle: settings.S3_ENDPOINT !== undefined,
    credentials: {
      accessKeyId: settings.S3_ACCESS_KEY_ID,
      secretAccessKey: settings.S3_SECRET_ACCESS_KEY,
    },
    // The SDK adds CRC32 headers by default, which R2 does not document. Uploads
    // are still protected: their signature covers a SHA-256 of the content.
    requestChecksumCalculation: "WHEN_REQUIRED",
    responseChecksumValidation: "WHEN_REQUIRED",
    requestHandler: {
      connectionTimeout: 5_000,
      // Until the response starts. A slow visitor's download may take longer.
      requestTimeout: 60_000,
      throwOnRequestTimeout: true,
      httpAgent: { maxSockets: MAX_CONNECTIONS },
      httpsAgent: { maxSockets: MAX_CONNECTIONS },
    },
  });
}

/** The bucket must be private: visitors only ever get files through the app. */
export function createS3Storage(
  settings: S3Settings,
  client: Pick<S3Client, "send"> = createS3Client(settings),
): StorageAdapter {
  const locate = (key: string) => ({ Bucket: settings.S3_BUCKET, Key: key });

  return {
    async put(key, content) {
      try {
        await client.send(
          new PutObjectCommand({
            ...locate(key),
            Body: content,
            ContentLength: content.byteLength,
            // Never overwrites an existing object.
            IfNoneMatch: "*",
          }),
        );
      } catch (error) {
        if (error instanceof S3ServiceException && error.$metadata.httpStatusCode === 412) {
          // On a retry, the object is our own: an earlier attempt was stored, but
          // its response got lost. Otherwise it existed before and must stay.
          if ((error.$metadata.attempts ?? 1) > 1) return;
          throw error;
        }
        // The object may have been stored even though the request failed.
        await client.send(new DeleteObjectCommand(locate(key))).catch((cause: unknown) => {
          console.error("A failed upload could not be removed from storage", cause);
        });
        throw error;
      }
    },

    async get(key) {
      try {
        const { Body } = await client.send(new GetObjectCommand(locate(key)));
        if (!Body) throw new Error("Storage returned no content");
        return Body.transformToWebStream();
      } catch (error) {
        // Only a missing object. A missing bucket is a configuration problem.
        if (error instanceof NoSuchKey) return null;
        throw error;
      }
    },

    async delete(key) {
      // S3 also reports success when the object is already gone.
      await client.send(new DeleteObjectCommand(locate(key)));
    },
  };
}
