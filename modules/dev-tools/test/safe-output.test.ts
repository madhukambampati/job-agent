import { describe, expect, it } from "vitest";
import { cleanSvg, htmlToMarkdown, optimizeSvg } from "../src/engine/more3";

const svg = (inner: string, attrs = "") => `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"${attrs}>${inner}</svg>`;
const RISK = /<\/?(?:[\w-]+:)?(?:script|foreignObject|iframe|handler)\b|\son\w+\s*=|(?:java|vb)script\s*:|data:text\/html|srcdoc/i;

describe("SVG Optimizer safety", () => {
  it.each([
    "<script>alert(1)</script>", "<SCRIPT href='a.js'/>", "<svg:script>alert(1)</svg:script>", "<script><![CDATA[ if (a < b) alert(1) ]]></script>",
    "<foreignObject><body xmlns='http://www.w3.org/1999/xhtml'><iframe src='https://a.b'/></body></foreignObject>", "<g><foreignObject><foreignObject/><p>x</p></foreignObject></g>",
    '<rect onclick="alert(1)"/>', "<rect\nonload = 'alert(1)' />", '<rect ev:onclick="a()"/>',
    '<a href="javascript:alert(1)"><path d="M0 0"/></a>', '<a xlink:href=" JaVa\tScript:alert(1)"><g/></a>', '<a href="&#106;ava&#x73;cript&#58;alert(1)"><g/></a>', '<a href="java&#10;script&colon;alert(1)"><g/></a>',
    '<a href="data:text/html,&lt;script&gt;alert(1)&lt;/script&gt;"><g/></a>', '<use href="data:image/svg+xml;base64,AAAA#x"/>',
    '<a><animate attributeName="href" values="https://a.b;javascript:alert(1)"/></a>', '<set attributeName="onmouseover" to="alert(1)"/>',
    "<style>a{background:url(javascript:alert(1))}</style>", "<scr<!-- -->ipt>alert(1)</scr<!-- -->ipt>",
  ])("takes out %s", bad => {
    const out = optimizeSvg(svg(`${bad}<circle r="5"/>`, ' onload="alert(1)"'), 2);
    expect(out).not.toMatch(RISK); expect(out).toContain('<circle r="5"/>'); expect(out.endsWith("</svg>")).toBe(true);
    expect(cleanSvg(out).removed).toBe(0);
  });
  it("keeps ordinary drawings, links and pictures", () => {
    const good = svg('<style>.a{fill:red}</style><a href="https://example.com/?a=1&amp;b=2"><path class="a" d="M0 0"/></a><image href="data:image/png;base64,AAAA"/><use xlink:href="#on"/><text x="1">on = "yes" &lt;b&gt;</text>');
    expect(cleanSvg(good)).toEqual({ text: good, removed: 0 });
  });
  it("refuses what it can't follow", () => {
    for (const bad of ["<g>", "<rect onload=alert(1)>", "<g></a>", "< script>x</script>"]) expect(() => optimizeSvg(svg(bad), 2), bad).toThrow();
  });
});

describe("HTML to Markdown safety", () => {
  it("keeps normal links", () => {
    expect(htmlToMarkdown('<a href="https://a.b/c?d=1&amp;e">w</a> <a href="http://a.b">h</a> <a href="mailto:a@b.c">m</a> <a href="/x">r</a> <img alt="p" src="i.png">').trim())
      .toBe("[w](https://a.b/c?d=1&e) [h](http://a.b) [m](mailto:a@b.c) [r](/x) ![p](i.png)");
  });
  it.each(["javascript:alert(1)", " JAVASCRIPT:alert(1)", "java\nscript:alert(1)", "&#106;avascript:alert(1)", "javascript&colon;alert(1)", "\u0001javascript:alert(1)", "vbscript:x", "data:text/html,<b>x</b>", "data:text/html;base64,AAAA", "file:///etc", "blob:x"])("drops the link %s and keeps its words", href => {
    expect(htmlToMarkdown(`<p>go <a href="${href.replace(/</g, "&lt;")}">here</a></p><img alt="pic" src="${href.replace(/</g, "&lt;")}">`).replace(/\s+/g, " ").trim()).toBe("go here pic");
  });
  it("a quote or > inside an address doesn't let it through", () => {
    expect(htmlToMarkdown(`<a href="javascript:alert('>')">x</a>`).trim()).toBe("x"); expect(htmlToMarkdown(`<a href="javascript:alert(1)>x</a>`)).not.toContain("javascript:");
  });
  it("text and addresses can't make a link of their own", () => {
    for (const html of ['<a href="https://a)[z](javascript:alert(1)">t</a>', '<p>[x](javascript:alert(1))</p>', '<p>&lt;a href="javascript:alert(1)"&gt;x&lt;/a&gt;</p>', '<img alt="x](javascript:alert(1))" src="a.png">', "<p>[x]: javascript:alert(1)</p>"])
      expect(htmlToMarkdown(html), html).not.toMatch(/(?<!\\)\]\s*[(:]\s*javascript:|\)\[z\]\(|(?<!\\)<a/);
  });
});
