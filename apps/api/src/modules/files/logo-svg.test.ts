import { describe, expect, it } from 'vitest';
import { isStaticLogoSvg } from './logo-svg.js';

const svg = (body: string) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20">${body}</svg>`);

describe('static SVG logo validation', () => {
  it('accepts vector paths, gradients and local references without rewriting the artwork', () => {
    expect(isStaticLogoSvg(svg('<defs><linearGradient id="g"><stop offset="0" stop-color="#fff"/></linearGradient></defs><path d="M0 0 L20 20" fill="url(#g)"/>'))).toBe(true);
    expect(isStaticLogoSvg(svg('<g id="shape"><rect width="10" height="10"/></g><use href="#shape"/>'))).toBe(true);
  });

  it.each([
    '<script>alert(1)</script>',
    '<path onload="alert(1)" d="M0 0"/>',
    '<foreignObject><p>not a logo</p></foreignObject>',
    '<use href="https://example.com/x.svg#shape"/>',
    '<use href="&#x6a;avascript:alert(1)"/>',
    '<path fill="url(https://example.com/x.svg)"/>',
    '<style>path { fill: red }</style>',
    '<path style="fill:red"/>',
    '<animate attributeName="href" to="https://example.com"/>',
    '<image href="data:image/png;base64,abc"/>',
    '<path xmlns="http://www.w3.org/1999/xhtml"/>',
  ])('rejects active or unsupported SVG: %s', (body) => {
    expect(isStaticLogoSvg(svg(body))).toBe(false);
  });

  it('rejects malformed, non-SVG and doctypes', () => {
    expect(isStaticLogoSvg(Buffer.from('<html/>'))).toBe(false);
    expect(isStaticLogoSvg(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg">'))).toBe(false);
    expect(isStaticLogoSvg(Buffer.from('<!DOCTYPE svg [<!ENTITY x SYSTEM "file:///etc/passwd">]><svg xmlns="http://www.w3.org/2000/svg">&x;</svg>'))).toBe(false);
  });
});
