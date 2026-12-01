import { htmlToText } from "./mail.transport.js";

describe("htmlToText", () => {
  it("strips tags and keeps line breaks", () => {
    expect(htmlToText("<h1>Hi</h1><p>Line 1<br>Line &amp; 2</p>")).toBe("Hi\nLine 1\nLine & 2");
  });
});
