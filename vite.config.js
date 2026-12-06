import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { createHash } from "crypto";
import { copyFileSync } from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { defineConfig } from "vite";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// GitHub Pages serves 404.html for any path without a file. Make it the app
// shell so unknown URLs still load the app, which shows its "Page not found"
// page. (scripts/prerender.js then overwrites index.html with the
// prerendered home page, leaving 404.html as the plain shell.)
function spaFallback() {
  let outDir;
  return {
    name: "spa-404-fallback",
    apply: "build",
    configResolved(config) {
      outDir = path.resolve(config.root, config.build.outDir);
    },
    closeBundle() {
      copyFileSync(
        path.join(outDir, "index.html"),
        path.join(outDir, "404.html")
      );
    },
  };
}

// GitHub Pages can't send custom response headers, so the Content Security
// Policy ships as a <meta> tag instead. Browsers enforce it the same way
// (except frame-ancestors, which only works as a header). The inline scripts
// in index.html are allowed by their hashes, worked out here at build time
// so editing them can't silently break the page. Build only: the dev server
// injects its own inline scripts for hot reload.
const thirdParty = {
  analytics: [
    "https://www.googletagmanager.com",
    "https://*.google-analytics.com",
    "https://*.google.com",
    "https://*.g.doubleclick.net",
  ],
  contactForm: [
    "https://api.web3forms.com",
    // Google Apps Script relay (apps-script/contact-relay/) and the
    // googleusercontent.com host it redirects to after running
    "https://script.google.com",
    "https://script.googleusercontent.com",
  ],
  projectPreviews: ["https://api.microlink.io"],
  projectScreenshots: ["https://*.microlink.io"],
};

function contentSecurityPolicy() {
  return {
    name: "content-security-policy",
    apply: "build",
    transformIndexHtml: {
      order: "post",
      handler(html) {
        // Inline scripts, skipping external ones and JSON-LD (data, not code)
        const inlineScripts = html.matchAll(
          /<script(?![^>]*\bsrc=)(?![^>]*application\/ld\+json)[^>]*>([\s\S]*?)<\/script>/g
        );
        const hashes = [...inlineScripts].map(([, body]) => {
          // Browsers hash the parsed text, where CRLF has become LF
          const text = body.replace(/\r\n?/g, "\n");
          const digest = createHash("sha256").update(text).digest("base64");
          return `'sha256-${digest}'`;
        });

        const policy = [
          "default-src 'self'",
          ["script-src 'self'", ...hashes, thirdParty.analytics[0]].join(" "),
          // Radix UI and React set inline styles
          "style-src 'self' 'unsafe-inline'",
          [
            "img-src 'self' data:",
            ...thirdParty.projectScreenshots,
            ...thirdParty.analytics,
          ].join(" "),
          "font-src 'self' data:",
          [
            "connect-src 'self'",
            ...thirdParty.contactForm,
            ...thirdParty.projectPreviews,
            ...thirdParty.analytics,
          ].join(" "),
          "object-src 'none'",
          "base-uri 'self'",
          "form-action 'self'",
          "upgrade-insecure-requests",
        ].join("; ");

        const charset = '<meta charset="UTF-8" />';
        if (!html.includes(charset)) {
          throw new Error(`index.html needs ${charset} to place the CSP after`);
        }
        // Right after the charset, so it covers every script that follows
        return html.replace(
          charset,
          `${charset}\n    <meta http-equiv="Content-Security-Policy" content="${policy}" />`
        );
      },
    },
  };
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss(), contentSecurityPolicy(), spaFallback()],
  server: {
    host: true,
    port: 3000,
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "src"),
    },
  },
});
