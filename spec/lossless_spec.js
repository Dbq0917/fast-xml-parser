'use strict';

import { XMLParser, LosslessXMLParser, LosslessXMLBuilder, losslessRoundTrip } from "../src/fxp.js";

describe("Lossless round-trip", function () {

  it("keeps every comment in document order", function () {
    const xml = [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<configCenter>',
      '  <!-- 维护说明: svc-0001 由 zhangsan 修改，原因: 扩容 -->',
      '  <service id="svc-0001">',
      '    <!-- inner note -->',
      '    <name>service-1</name>',
      '  </service>',
      '  <!-- trailing note -->',
      '</configCenter>',
      ''
    ].join("\n");

    const result = losslessRoundTrip(xml);
    expect(result).toBe(xml);
    expect((result.match(/<!--/g) || []).length).toBe(3);
  });

  it("preserves self-closing vs paired empty tag syntax", function () {
    const xml = '<root><selfClosed/><withAttrs a="1"/><paired></paired></root>';
    expect(losslessRoundTrip(xml)).toBe(xml);

    const tree = new LosslessXMLParser().parse(xml);
    const root = tree[0].root;
    expect(root[0][":#"]).toBe(true);
    expect(root[1][":#"]).toBe(true);
    expect(root[2][":#"]).toBeUndefined();
  });

  it("does not add the self-closing marker to the default ordered parser", function () {
    const tree = new XMLParser({ preserveOrder: true, ignoreAttributes: false })
      .parse('<root><a/></root>');
    expect(JSON.stringify(tree)).not.toContain('":#"');
  });

  it("preserves inter-tag whitespace and newlines", function () {
    const xml = '<root>\n  <a>1</a>\n  <b>\n    text\n  </b>\n\t<c/>\n</root>\n';
    expect(losslessRoundTrip(xml)).toBe(xml);
  });

  it("keeps attribute entity references and quote style verbatim", function () {
    const xml = `<root a="a&amp;b" b='single&#34;quoted&#34;' c="x&lt;y &gt; z" d="&#x41;"/>`;
    expect(losslessRoundTrip(xml)).toBe(xml);
  });

  it("preserves valueless boolean attributes when enabled", function () {
    const xml = '<root disabled checked="x" readonly/>';
    const parser = new LosslessXMLParser({ allowBooleanAttributes: true });
    const builder = new LosslessXMLBuilder();
    expect(builder.build(parser.parse(xml))).toBe(xml);
  });

  it("keeps text entities and CDATA verbatim", function () {
    const xml = '<root><a>1 &lt; 2 &amp;&amp; 3</a><b><![CDATA[ raw <>& stuff ]]></b></root>';
    expect(losslessRoundTrip(xml)).toBe(xml);
  });

  it("round-trips processing instructions including free text", function () {
    const cases = [
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><root/>',
      '<?xml-stylesheet type="text/xsl" href="style.xsl"?><root/>',
      '<?pi raw data?>',
      '<?pi?><root/>',
      '<?xml version="1.0"?><?pi do something?><root a=\'1\'/>'
    ];
    for (const xml of cases) {
      expect(losslessRoundTrip(xml)).toBe(xml);
    }
  });

  it("accepts Buffer input", function () {
    const xml = '<?xml version="1.0"?>\n<root><!-- c --><a x=\'1\'/></root>\n';
    expect(losslessRoundTrip(Buffer.from(xml))).toBe(xml);
  });

  it("supports split parse/build APIs and reuse across documents", function () {
    const parser = new LosslessXMLParser();
    const builder = new LosslessXMLBuilder();
    const first = '<root><a/></root>';
    const second = '<other><!-- x --></other>';
    expect(builder.build(parser.parse(first))).toBe(first);
    expect(builder.build(parser.parse(second))).toBe(second);
  });

  it("round-trips a 5000-service config with 5000 comments byte for byte", function () {
    const lines = ['<?xml version="1.0" encoding="UTF-8"?>', '<configCenter>'];
    for (let i = 0; i < 5000; i++) {
      const id = String(i).padStart(4, "0");
      lines.push(`  <!-- 维护说明 ${id}: zhangsan 2026-12-01 扩容 -->`);
      lines.push(`  <service id="svc-${id}" owner="ops&amp;qa" note="a&lt;b &#34;q&#34;">`);
      lines.push(`    <name>service-${id}</name>`);
      lines.push(`    <flag/><backup></backup>`);
      lines.push('  </service>');
    }
    lines.push('</configCenter>');
    const xml = lines.join("\n") + "\n";

    const result = losslessRoundTrip(xml);
    expect(result).toBe(xml);
    expect(result.split("\n").length).toBe(xml.split("\n").length);
    expect((result.match(/<!--/g) || []).length).toBe(5000);
    expect(result.indexOf("\n")).not.toBe(-1);
  });

  it("stays within the latency budget on the 5000-service document", function () {
    const lines = ['<?xml version="1.0"?>', '<r>'];
    for (let i = 0; i < 5000; i++) {
      const id = String(i).padStart(4, "0");
      lines.push(`<!--note ${id} zs scale-->`);
      lines.push(`<s id="${id}" o="a&amp;b" n="x&lt;y &#34;z&#34;"><n>s${id}</n><f/><b></b></s>`);
    }
    lines.push('</r>');
    const xml = lines.join("\n") + "\n";

    const parser = new LosslessXMLParser();
    const builder = new LosslessXMLBuilder();
    for (let i = 0; i < 10; i++) builder.build(parser.parse(xml));

    const samples = [];
    let result;
    for (let i = 0; i < 7; i++) {
      const start = performance.now();
      result = builder.build(parser.parse(xml));
      samples.push(performance.now() - start);
    }
    samples.sort((a, b) => a - b);

    expect(result).toBe(xml);
    // Median stays around 40-50ms locally; 140ms leaves headroom under the
    // 150ms budget while absorbing CI/full-suite scheduling noise.
    expect(samples[3]).toBeLessThan(140);
  });
});
