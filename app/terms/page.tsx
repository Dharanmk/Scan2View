import type { Metadata } from "next";
import { LegalPage, LegalSection } from "@/components/legal-page";
import { MAX_UPLOAD_MB } from "@/lib/validation/upload-policy";

export const metadata: Metadata = { title: "Terms" };

export default function TermsPage() {
  return (
    <LegalPage title="Terms">
      <LegalSection title="What the service does">
        <p>
          Scan2View stores a file you upload, creates a QR code for it, and lets anyone with the code
          or link view and download the file for a limited time. One file can be up to{" "}
          {MAX_UPLOAD_MB} MB, and the number of uploads and downloads per visitor is limited.
        </p>
      </LegalSection>

      <LegalSection title="How long files are available">
        <p>
          You choose 1, 7, or 30 days. After that, the link and any printed QR code stop working. An
          upload that you do not confirm expires after one hour. Expired and deleted files cannot be
          restored through this site, so keep your own copy.
        </p>
      </LegalSection>

      <LegalSection title="Your responsibilities">
        <ul>
          <li>Upload only files that you have the right to share.</li>
          <li>Do not upload anything unlawful or harmful, such as malware.</li>
          <li>Do not upload confidential files. Anyone with the link can open them.</li>
          <li>Do not try to get around the upload limits or disrupt the service.</li>
        </ul>
      </LegalSection>

      <LegalSection title="Deleting a file">
        <p>
          You can delete a file early only from the page shown after you create its QR code. The site
          has no accounts, so there is no other way to prove that a file is yours.
        </p>
      </LegalSection>

      <LegalSection title="To be completed before launch">
        <p>
          Who operates this service, how to contact them and report a file, availability and
          liability, and which law applies.
        </p>
      </LegalSection>
    </LegalPage>
  );
}
