// Sugar drawings (lib/sugar/svg.ts): the strict sanitiser rebuilds every
// drawing in one canonical form; nothing but path data and palette colours
// survives – scripts, event handlers, links, foreignObject, styles,
// entities, CDATA and huge input are dropped or refused.
import { describe, expect, it } from "vitest";
import { MAX_SVG_BYTES, MAX_SVG_PATHS, SUGAR_PALETTE, canonicalPathData, isCanonicalSugarSvg, sanitizeSugarSvg, svgDataUrl } from "@/lib/sugar/svg";

const HEAD = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 358 150">';
const stroke = (d: string, color = "#EC008C") => `<path d="${d}" fill="none" stroke="${color}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>`;
const clean = (input: string) => {
  const r = sanitizeSugarSvg(input);
  if (!r.ok) throw new Error(r.message);
  return r.svg;
};

describe("sanitizeSugarSvg", () => {
  it("keeps a drawing from the pad as it is (canonical in, canonical out)", () => {
    const svg = `${HEAD}${stroke("M 10 20 L 30.5 40.25 Z")}${stroke("M 1 1 C 2 2 3 3 4 4", "#00AEEF")}</svg>`;
    expect(clean(svg)).toBe(svg);
    expect(isCanonicalSugarSvg(svg)).toBe(true);
  });

  it("rewrites messy but harmless input canonically", () => {
    const out = clean(`<?xml version="1.0"?><svg width="358" height="150" viewBox="0,0,358,150" xmlns="http://www.w3.org/2000/svg">
      <g><path stroke-width='6.123' stroke='#ec008c' d='M10,20L30.555,40e0' fill='none' stroke-linecap="butt"/></g>
      <path d="m1 2l3 4" fill="#7AC143" /></svg>`);
    expect(out).toBe(
      `${HEAD}<path d="M 10 20 L 30.56 40" fill="none" stroke="#EC008C" stroke-width="6.12" stroke-linecap="round" stroke-linejoin="round"/>` +
        `<path d="m 1 2 l 3 4" fill="#7AC143" stroke="none" stroke-width="0" stroke-linecap="round" stroke-linejoin="round"/></svg>`
    );
    expect(isCanonicalSugarSvg(out!)).toBe(true);
  });

  it("drops scripts and every element that is not a path", () => {
    const out = clean(`<svg viewBox="0 0 358 150"><script>alert(1)</script><foreignObject><div onclick="x()">hi</div></foreignObject>
      <image href="https://evil.example/x.png"/><use xlink:href="#a"/><style>path{fill:url(javascript:alert(1))}</style>
      <a href="javascript:alert(1)"><text>click</text></a>${stroke("M 0 0 L 5 5")}</svg>`);
    expect(out).toBe(`${HEAD}${stroke("M 0 0 L 5 5")}</svg>`);
    expect(out).not.toMatch(/script|foreign|href|style|onclick|text|image|use/i);
  });

  it("drops event handlers, href, xlink:href, style, transform, class and id on paths", () => {
    const out = clean(
      `<svg viewBox="0 0 358 150"><path d="M 0 0 L 1 1" stroke="#EC008C" onload="alert(1)" onmouseover='x()' href="javascript:alert(1)" xlink:href="//evil" style="stroke:url(#x)" transform="scale(9)" class="a" id="b" filter="url(#f)" mask="url(#m)"/></svg>`
    );
    expect(out).toBe(`${HEAD}${stroke("M 0 0 L 1 1")}</svg>`);
  });

  it("refuses path data with anything but commands and numbers", () => {
    for (const d of ['M 0 0 L 1 1" onload="alert(1)', "M 0 0 url(javascript:x)", "M0 0 &lt;script&gt;", "M 0 0 L x 1", "L 1 1", "M 1e999 0", "M 0 0 L 1 1 ;"]) {
      expect(canonicalPathData(d), d).toBeNull();
    }
    expect(clean(`<svg viewBox="0 0 358 150"><path d="M 0 0 L 1 1 &#x22; onload=&#x22;x()" stroke="#EC008C"/></svg>`)).toBeNull();
  });

  it("allows only the five palette colours (others become none; nothing to draw = no path)", () => {
    expect(SUGAR_PALETTE.map((c) => c.hex)).toEqual(["#1D1B3A", "#EC008C", "#00AEEF", "#F47B20", "#7AC143"]);
    expect(clean(`<svg viewBox="0 0 358 150"><path d="M 0 0 L 1 1" stroke="red" fill="url(#g)"/></svg>`)).toBeNull();
    expect(clean(`<svg viewBox="0 0 358 150"><path d="M 0 0 L 1 1" stroke="#ff0000" fill="#F47B20"/></svg>`)).toContain('fill="#F47B20" stroke="none"');
    // No fill given: SVG would fill black – the pad's ink instead.
    expect(clean(`<svg viewBox="0 0 358 150"><path d="M 0 0 L 1 1 Z"/></svg>`)).toContain('fill="#1D1B3A" stroke="none"');
  });

  it("ignores comments, CDATA, processing instructions and entity definitions", () => {
    const out = clean(`<?xml version="1.0"?><!DOCTYPE svg [<!ENTITY x "<script>alert(1)</script>">]>
      <svg viewBox="0 0 358 150"><!-- <script>alert(1)</script> --><![CDATA[<script>alert(2)</script>]]>&x;${stroke("M 0 0 L 2 2")}</svg>`);
    expect(out).toBe(`${HEAD}${stroke("M 0 0 L 2 2")}</svg>`);
  });

  it("fixes the view box to 0 0 W H (else the pad's size)", () => {
    expect(clean(`<svg viewBox="0 0 716 300">${stroke("M 0 0")}</svg>`)).toContain('viewBox="0 0 716 300"');
    expect(clean(`<svg viewBox="-50 -50 99999 1">${stroke("M 0 0")}</svg>`)).toContain('viewBox="0 0 358 150"');
    expect(clean(`<svg>${stroke("M 0 0")}</svg>`)).toContain('viewBox="0 0 358 150"');
  });

  it("refuses non-SVG input and anything too big", () => {
    expect(sanitizeSugarSvg(null)).toMatchObject({ ok: false, error: "not_svg" });
    expect(sanitizeSugarSvg("<html><path d='M 0 0'/></html>")).toMatchObject({ ok: false, error: "not_svg" });
    expect(sanitizeSugarSvg(`<svg>${" ".repeat(MAX_SVG_BYTES)}</svg>`)).toMatchObject({ ok: false, error: "too_large" });
    const many = `<svg>${stroke("M 0 0 L 1 1").repeat(MAX_SVG_PATHS + 1)}</svg>`;
    expect(sanitizeSugarSvg(many)).toMatchObject({ ok: false, error: "too_many_paths" });
    expect(sanitizeSugarSvg(`<svg>${stroke("M 0 0 L 1 1").repeat(MAX_SVG_PATHS)}</svg>`)).toMatchObject({ ok: true, paths: MAX_SVG_PATHS });
    // Within 100 KB in, but too big once written out ("L1" → "L 1 ").
    const long = `M0${"L1".repeat(45_000)}`;
    expect(sanitizeSugarSvg(`<svg><path d="${long}" stroke="#EC008C"/></svg>`)).toMatchObject({ ok: false, error: "too_large" });
  });

  it("is quick on hostile input (no catastrophic backtracking)", () => {
    const evil = `<svg viewBox="0 0 358 150">${"<path d=\"M".repeat(5_000)}${"<".repeat(40_000)}`;
    const t = performance.now();
    sanitizeSugarSvg(evil);
    expect(performance.now() - t).toBeLessThan(1000);
  });

  it("an empty drawing is no drawing", () => {
    expect(sanitizeSugarSvg('<svg viewBox="0 0 358 150"></svg>')).toEqual({ ok: true, svg: null, paths: 0 });
  });
});

describe("isCanonicalSugarSvg (the database's check)", () => {
  it("refuses everything that is not exactly the canonical form", () => {
    for (const bad of [
      `${HEAD}</svg>`,
      `${HEAD}${stroke("M 0 0")}<script/></svg>`,
      `${HEAD}${stroke("M 0 0", "red")}</svg>`,
      `${HEAD.replace("358", "0358")}${stroke("M 0 0")}</svg>`,
      `${HEAD}${stroke("M 0 0").replace("/>", ' onload="x"/>')}</svg>`,
      `${HEAD}${stroke("M 0 0")}</svg> `,
      `${HEAD}${stroke("M 0,0")}</svg>`,
    ]) {
      expect(isCanonicalSugarSvg(bad), bad).toBe(false);
    }
  });
});

describe("svgDataUrl", () => {
  it("encodes the drawing for an <img>", () => {
    expect(svgDataUrl(`${HEAD}${stroke("M 0 0")}</svg>`)).toMatch(/^data:image\/svg\+xml;charset=utf-8,%3Csvg/);
  });
});
