/** Response of POST /api/files. The delete token is only ever returned here. */
export interface UploadResult {
  id: string;
  fileName: string;
  viewerUrl: string;
  /** ISO 8601 */
  expiresAt: string;
  deleteToken: string;
}
