import { describe, expect, it } from "vitest";
import { escapeMd, templateReport } from "../src/tools/generate-bug-report.tool.js";

describe("escapeMd", () => {
  it("escapes Markdown/HTML control characters and newlines", () => {
    expect(escapeMd("a|b [x](y) `c` \\ <img src=x onerror=1> & d\ne")).toBe(
      "a\\|b \\[x\\](y) \\`c\\` \\\\ &lt;img src=x onerror=1&gt; &amp; d e"
    );
  });
});

describe("templateReport", () => {
  it("does not let issue text inject HTML or new sections", () => {
    const report = templateReport({
      title: "t",
      issuesFound: [{ code: "X", severity: "high", description: "<script>alert(1)</script>\n## Fake", recommendation: "[click](http://evil)" }],
      screenshots: [],
      notes: "line1\n# Heading",
    });
    expect(report).not.toContain("<script>");
    expect(report).not.toMatch(/^## Fake/m);
    expect(report).not.toMatch(/^# Heading/m);
    expect(report).toContain("\\[click\\](http://evil)");
  });
});
