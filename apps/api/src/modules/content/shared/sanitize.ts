import sanitizeHtml from "sanitize-html";

/**
 * Notes are authored as HTML in the admin editor and shown to students as
 * HTML, so they're cleaned on save with a strict allow-list: no scripts,
 * styles, event handlers, iframes or javascript: URLs. Even a compromised
 * admin account can't inject code into students' browsers.
 */
export function sanitizeNoteHtml(html: string): string {
  return sanitizeHtml(html, {
    allowedTags: [
      "p",
      "br",
      "hr",
      "h2",
      "h3",
      "h4",
      "strong",
      "b",
      "em",
      "i",
      "u",
      "s",
      "sub",
      "sup",
      "blockquote",
      "code",
      "pre",
      "ul",
      "ol",
      "li",
      "a",
      "table",
      "thead",
      "tbody",
      "tr",
      "th",
      "td",
      "mark",
    ],
    allowedAttributes: {
      a: ["href", "title", "target", "rel"],
      td: ["colspan", "rowspan"],
      th: ["colspan", "rowspan"],
      code: ["class"],
    },
    allowedSchemes: ["http", "https", "mailto"],
    allowedClasses: { code: ["language-*"] },
    transformTags: {
      // External links open safely in a new tab.
      a: sanitizeHtml.simpleTransform("a", {
        target: "_blank",
        rel: "noopener noreferrer nofollow",
      }),
      h1: "h2",
    },
  }).trim();
}
