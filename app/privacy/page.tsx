import type { Metadata } from "next";
import { LegalPage, LegalSection } from "@/components/legal-page";

export const metadata: Metadata = { title: "Privacy" };

/** Describes what the code does. Update it whenever stored data or retention changes. */
export default function PrivacyPage() {
  return (
    <LegalPage title="Privacy">
      <LegalSection title="Files you upload">
        <p>
          A new upload is a private draft. If you do not confirm it, it expires after one hour. When
          you confirm it, the file is available for the period you choose: 1, 7, or 30 days.
        </p>
        <p>
          Anyone who has the QR code or the viewer link can view and download a confirmed file until
          it expires. There is no password, so share the link only with people who may see the file.
        </p>
        <p>
          An expired file or draft can no longer be opened. The stored file is removed by a cleanup
          job that runs separately, so it can remain in storage for some time after it expires.
        </p>
      </LegalSection>

      <LegalSection title="Deleting a file early">
        <p>
          You can delete a file before it expires with the Delete now button, which is shown only on
          the page you see after creating the QR code. Once you leave that page, the file stays
          available until it expires.
        </p>
      </LegalSection>

      <LegalSection title="Metadata in images">
        <p>
          Photos can contain details such as location, date, and camera. For PNG, JPG, and WEBP
          images, the option to remove this metadata is on by default, and you can turn it off.
        </p>
        <p>Metadata is not removed, and visitors can read it, when:</p>
        <ul>
          <li>you turn the option off,</li>
          <li>you choose to use the original unchanged,</li>
          <li>the image is animated, or</li>
          <li>the file is of any other type, such as PDF, SVG, or a 3D model.</li>
        </ul>
      </LegalSection>

      <LegalSection title="Records we keep">
        <p>To run the service, the server keeps a record of each upload. It contains:</p>
        <ul>
          <li>the file name, type, and size,</li>
          <li>when it was uploaded, when it expires, and when it was deleted,</li>
          <li>its status and where it is stored, and</li>
          <li>a one-way hash of the code that lets you delete it.</li>
        </ul>
        <p>This record, including the file name, remains after the file itself is deleted.</p>
      </LegalSection>

      <LegalSection title="IP addresses">
        <p>
          To limit how much one visitor can upload and download, the server counts uploads and
          downloads by IP address. These counts are held in the memory of the server and are not
          saved in the database.
        </p>
      </LegalSection>

      <LegalSection title="Cookies">
        <p>
          If you use the light and dark theme button, your choice is saved in a cookie for up to one
          year. It holds only the word light or dark. If you pause the background animation, that
          choice is also saved in a cookie, for up to one year or until you turn the animation on
          again.
        </p>
      </LegalSection>

      <LegalSection title="To be completed before launch">
        <p>
          Who operates this service, how to contact them, your legal rights, and which companies
          process data for the service.
        </p>
      </LegalSection>
    </LegalPage>
  );
}
