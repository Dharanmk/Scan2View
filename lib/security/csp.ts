/**
 * Content Security Policy for app pages. Only scripts carrying this request's
 * nonce, and scripts those load, may run.
 */
export function contentSecurityPolicy(nonce: string, isDevelopment: boolean): string {
  const directives = {
    "default-src": ["'self'"],
    "script-src": [
      "'self'",
      `'nonce-${nonce}'`,
      "'strict-dynamic'",
      // React uses eval for debugging information in development only.
      ...(isDevelopment ? ["'unsafe-eval'"] : []),
    ],
    // A nonce would disable 'unsafe-inline', which the development overlay needs.
    "style-src": ["'self'", isDevelopment ? "'unsafe-inline'" : `'nonce-${nonce}'`],
    // data: is the QR code; blob: previews a chosen image and reads its size.
    "img-src": ["'self'", "data:", "blob:"],
    "font-src": ["'self'"],
    // glTF models fetch their embedded buffers from data: and textures from blob:.
    // The preview before an upload reads PDFs and models from blob: too.
    "connect-src": ["'self'", "data:", "blob:", ...(isDevelopment ? ["ws:", "wss:"] : [])],
    // The pdf.js worker. Its WebAssembly decoders need no permission here, because
    // a worker follows the policy of its own script, and /_next/static has none.
    // If it ever gets this one, script-src will need 'wasm-unsafe-eval'.
    "worker-src": ["'self'"],
    "object-src": ["'none'"],
    "frame-src": ["'none'"],
    "base-uri": ["'none'"],
    "form-action": ["'self'"],
    "frame-ancestors": ["'none'"],
  };
  return Object.entries(directives)
    .map(([name, sources]) => `${name} ${sources.join(" ")}`)
    .join("; ");
}
