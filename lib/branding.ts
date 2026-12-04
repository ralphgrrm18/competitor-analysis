// Agency branding shown on client reports when "branded" is on.
// Light blue header with dark navy text (readable on screen and in PDFs).
// Drop a logo into /public and set `logoSrc` (e.g. "/agency-logo.png") to use it.
export const AGENCY = {
  name: "Ring Ring Marketing",
  website: "ringringmarketing.com",
  headerBg: "#e0f2fe",     // light blue
  headerText: "#0c4a6e",   // dark navy
  headerBorder: "#bae6fd",
  logoSrc: "/agency-logo.png" as string | null,
};
