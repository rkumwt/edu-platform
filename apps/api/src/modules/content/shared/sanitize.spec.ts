import { sanitizeNoteHtml } from "./sanitize.js";

describe("sanitizeNoteHtml", () => {
  it("keeps formatting", () => {
    const html =
      '<h2>Stacks</h2><p><strong>LIFO</strong> and <em>push/pop</em></p><ul><li>one</li></ul><pre><code class="language-c">int x;</code></pre>';
    expect(sanitizeNoteHtml(html)).toBe(html);
  });

  it("removes scripts, handlers, styles and javascript: links", () => {
    const out = sanitizeNoteHtml(
      '<p onclick="steal()" style="color:red">Hi<script>alert(1)</script></p><a href="javascript:alert(1)">x</a><img src=x onerror=alert(1)><iframe src="https://evil"></iframe>',
    );
    expect(out).not.toMatch(/script|onclick|style=|javascript:|onerror|iframe|<img/i);
    expect(out).toContain("<p>Hi</p>");
  });

  it("forces safe attributes on links and downgrades h1", () => {
    expect(sanitizeNoteHtml('<h1>T</h1><a href="https://x.com">x</a>')).toBe(
      '<h2>T</h2><a href="https://x.com" target="_blank" rel="noopener noreferrer nofollow">x</a>',
    );
  });

  it("keeps Hindi text intact", () => {
    expect(sanitizeNoteHtml("<p>डेटा संरचना</p>")).toBe("<p>डेटा संरचना</p>");
  });
});
