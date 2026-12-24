import { SaxesParser } from 'saxes';

const SVG = 'http://www.w3.org/2000/svg';
const XLINK = 'http://www.w3.org/1999/xlink';
const XMLNS = 'http://www.w3.org/2000/xmlns/';
const XML = 'http://www.w3.org/XML/1998/namespace';
const ELEMENTS = new Set('svg g path rect circle ellipse line polyline polygon defs clipPath mask linearGradient radialGradient stop pattern symbol use text tspan title desc'.split(' '));
const ATTRIBUTES = new Set('id class version width height viewBox preserveAspectRatio x y x1 y1 x2 y2 cx cy r rx ry fx fy fr dx dy rotate d points transform fill fill-opacity fill-rule stroke stroke-width stroke-linecap stroke-linejoin stroke-miterlimit stroke-opacity stroke-dasharray stroke-dashoffset opacity clip-path clip-rule clipPathUnits mask maskUnits maskContentUnits gradientUnits gradientTransform spreadMethod offset stop-color stop-opacity patternUnits patternContentUnits patternTransform font-family font-size font-weight font-style text-anchor dominant-baseline alignment-baseline letter-spacing direction unicode-bidi textLength lengthAdjust display visibility vector-effect color shape-rendering href'.split(' '));
const FRAGMENT = /^#[a-zA-Z0-9_.:-]+$/;
const LOCAL_URL = /^url\(\s*#[a-zA-Z0-9_.:-]+\s*\)$/i;

/**
 * Accept a deliberately small, static SVG subset, never rewrite the official artwork. An XML parser
 * resolves entities before validation. Scripts, styles, external resources, foreignObject, animation,
 * doctypes and processing instructions are all rejected. Simple vector logos remain byte-identical.
 */
export function isStaticLogoSvg(body: Buffer): boolean {
  try {
    const source = new TextDecoder('utf-8', { fatal: true }).decode(body);
    const reject = () => { throw new Error('unsafe SVG'); };
    const parser = new SaxesParser({ xmlns: true as const });
    let count = 0;
    let depth = 0;
    let root = false;
    parser.on('error', reject);
    parser.on('doctype', reject);
    parser.on('processinginstruction', reject);
    parser.on('xmldecl', (decl) => { if (decl.encoding && !/^utf-8$/i.test(decl.encoding)) reject(); });
    parser.on('opentag', (tag) => {
      if (++count > 5000 || ++depth > 64 || tag.uri !== SVG || !ELEMENTS.has(tag.local)) reject();
      if (depth === 1) {
        if (root || tag.local !== 'svg') reject();
        root = true;
      }
      for (const attr of Object.values(tag.attributes)) {
        const { uri, local, value } = attr;
        if (uri === XMLNS) { if (value !== SVG && value !== XLINK && value !== XML) reject(); continue; }
        if (uri === XML && local === 'space') { if (value !== 'preserve' && value !== 'default') reject(); continue; }
        if (uri && !(uri === XLINK && local === 'href')) reject();
        if (!ATTRIBUTES.has(local)) reject();
        if (local === 'href') { if (!FRAGMENT.test(value)) reject(); continue; }
        // Reject CSS escapes and any non-fragment URL or external directive.
        if (/[\\@]/.test(value) || value.includes('/*')) reject();
        if (/url\s*\(/i.test(value) && !LOCAL_URL.test(value)) reject();
      }
    });
    parser.on('closetag', () => { depth--; });
    parser.write(source).close();
    return root && depth === 0;
  } catch {
    return false;
  }
}
