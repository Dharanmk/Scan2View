/** Response of POST /api/files. */
export interface Draft {
  id: string;
  /** Opens, publishes, and deletes the file. Only ever returned here. */
  token: string;
  /** ISO 8601 */
  draftExpiresAt: string;
}

export type DraftVersion = "original" | "processed";

/** Response of POST /api/files/[id]/publish. */
export interface PublishedFile {
  id: string;
  fileName: string;
  viewerUrl: string;
  /** ISO 8601 */
  expiresAt: string;
}
