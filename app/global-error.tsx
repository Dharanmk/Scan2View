"use client";

import ErrorPage from "./error";
import "./globals.css";

interface GlobalErrorProps {
  error: unknown;
  retry: () => void;
}

/** Replaces the root layout when the layout itself fails, so it renders its own document. */
export default function GlobalError(props: GlobalErrorProps) {
  return (
    <html lang="en">
      <body>
        <title>Something went wrong | Scan2View</title>
        <main>
          <ErrorPage {...props} />
        </main>
      </body>
    </html>
  );
}
