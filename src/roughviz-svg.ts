import { createRequire } from 'node:module';
import { JSDOM } from 'jsdom';
import type { ContributionData, LanguageStat } from './fetch.js';
import { getEmbeddedFontCss } from './font.js';
import { PALETTES, type PaletteName, type ThemeMode, type ThemePalette } from './palettes.js';

const require = createRequire(import.meta.url);

export interface RoughVizRenderOptions {
  title: string;
  palette: PaletteName;
  theme: ThemeMode;
}

interface RoughVizDonutOptions {
  element: string;
  title?: string;
  titleFontSize?: string;
  data: { labels: string[]; values: number[] };
  colors?: string[];
  fillStyle?: string;
  fillWeight?: number;
  innerStrokeWidth?: number;
  strokeWidth?: number;
  roughness?: number;
  bowing?: number;
  font?: string;
  legend?: boolean;
  legendPosition?: 'left' | 'right';
  interactive?: boolean;
  margin?: { top: number; right: number; bottom: number; left: number };
}

interface RoughVizBarOptions {
  element: string;
  title?: string;
  titleFontSize?: string;
  data: { labels: string[]; values: number[] };
  color?: string;
  stroke?: string;
  strokeWidth?: number;
  fillStyle?: string;
  fillWeight?: number;
  innerStrokeWidth?: number;
  roughness?: number;
  axisRoughness?: number;
  axisStrokeWidth?: number;
  axisFontSize?: string;
  labelFontSize?: string;
  padding?: number;
  font?: string;
  interactive?: boolean;
  yLabel?: string;
  margin?: { top: number; right: number; bottom: number; left: number };
}

interface RoughVizModule {
  Donut: new (options: RoughVizDonutOptions) => unknown;
  Bar: new (options: RoughVizBarOptions) => unknown;
}

const MONTH_NAMES = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

const CARD_WIDTH = 880;
const CARD_X = 12;
const CARD_Y = 12;
const CARD_W = CARD_WIDTH - 30;
const SVG_NS = 'http://www.w3.org/2000/svg';

let cachedRoughViz: RoughVizModule | null = null;
let cachedDom: JSDOM | null = null;

function ensureRoughViz(): { dom: JSDOM; roughViz: RoughVizModule } {
  if (cachedDom && cachedRoughViz) {
    return { dom: cachedDom, roughViz: cachedRoughViz };
  }

  const dom = new JSDOM('<!DOCTYPE html><html><body></body></html>', {
    pretendToBeVisual: true,
  });

  const g = globalThis as Record<string, unknown>;
  g.window = dom.window;
  g.document = dom.window.document;
  g.self = dom.window;
  g.HTMLElement = dom.window.HTMLElement;
  g.SVGElement = dom.window.SVGElement;
  g.Node = dom.window.Node;
  g.Element = dom.window.Element;

  const origGetBCR = dom.window.Element.prototype.getBoundingClientRect;
  dom.window.Element.prototype.getBoundingClientRect = function (this: Element) {
    const w = Number.parseFloat(this.getAttribute('data-width') || '0');
    const h = Number.parseFloat(this.getAttribute('data-height') || '0');
    if (w > 0 && h > 0) {
      return {
        x: 0,
        y: 0,
        left: 0,
        top: 0,
        right: w,
        bottom: h,
        width: w,
        height: h,
        toJSON() {
          return this;
        },
      } as DOMRect;
    }
    return origGetBCR.call(this);
  };

  cachedDom = dom;
  cachedRoughViz = require('rough-viz') as RoughVizModule;
  return { dom, roughViz: cachedRoughViz };
}

function roundedRectPath(x: number, y: number, w: number, h: number, r: number): string {
  const radius = Math.min(r, w / 2, h / 2);
  return [
    `M ${x + radius} ${y}`,
    `L ${x + w - radius} ${y}`,
    `Q ${x + w} ${y} ${x + w} ${y + radius}`,
    `L ${x + w} ${y + h - radius}`,
    `Q ${x + w} ${y + h} ${x + w - radius} ${y + h}`,
    `L ${x + radius} ${y + h}`,
    `Q ${x} ${y + h} ${x} ${y + h - radius}`,
    `L ${x} ${y + radius}`,
    `Q ${x} ${y} ${x + radius} ${y}`,
    'Z',
  ].join(' ');
}

function formatUpdatedDate(iso: string): string {
  const date = new Date(iso);
  return `Updated ${MONTH_NAMES[date.getUTCMonth()]} ${date.getUTCDate()}, ${date.getUTCFullYear()}`;
}

function buildLanguageSeries(languages: LanguageStat[]): { labels: string[]; values: number[] } {
  const positive = languages.filter((l) => l.size > 0).sort((a, b) => b.size - a.size);
  if (positive.length === 0) {
    return { labels: ['No Data (100%)'], values: [100] };
  }

  const top = positive.slice(0, 5);
  const otherSize = positive.slice(5).reduce((sum, l) => sum + l.size, 0);
  if (otherSize > 0) {
    top.push({ name: 'Other', size: otherSize, color: '#9EA6B2' });
  }

  const totalBytes = top.reduce((sum, l) => sum + l.size, 0);
  return {
    labels: top.map((l) => `${l.name} (${((l.size / totalBytes) * 100).toFixed(1)}%)`),
    values: top.map((l) => Math.round((l.size / totalBytes) * 1000) / 10),
  };
}

function buildMonthlySeries(data: ContributionData): { labels: string[]; values: number[] } {
  const monthlyMap = new Map<string, number>();
  for (const week of data.weeks) {
    for (const day of week.days) {
      const ym = day.date.slice(0, 7);
      monthlyMap.set(ym, (monthlyMap.get(ym) ?? 0) + day.count);
    }
  }

  const sorted = [...monthlyMap.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  const last12 = sorted.slice(-12);

  return {
    labels: last12.map(([ym]) => MONTH_NAMES[Number.parseInt(ym.slice(5, 7), 10) - 1] ?? ym),
    values: last12.map(([, count]) => count),
  };
}

function finalizeCardSvg(
  doc: Document,
  container: HTMLElement,
  opts: {
    width: number;
    height: number;
    idPrefix: string;
    themeMode: ThemeMode;
    theme: ThemePalette;
    title: string;
    footerRight: string;
    updatedAt: string;
    postProcess?: (svg: SVGSVGElement) => void;
  },
): string {
  const svg = container.querySelector('svg');
  if (!svg) {
    throw new Error(`roughViz failed to render SVG in #${container.id}`);
  }

  const { width, height, idPrefix, themeMode, theme } = opts;
  const cardH = height - 30;
  const cardPath = roundedRectPath(CARD_X, CARD_Y, CARD_W, cardH, 18);
  const shadowPath = roundedRectPath(CARD_X + 6, CARD_Y + 6, CARD_W, cardH, 18);
  const patternId = `${idPrefix}-dot-grid-${themeMode}`;
  const clipId = `${idPrefix}-card-clip-${themeMode}`;

  svg.setAttribute('xmlns', SVG_NS);
  svg.setAttribute('width', String(width));
  svg.setAttribute('height', String(height));
  svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', opts.title);

  // Strip interactive foreignObject tooltips if present
  svg.querySelectorAll('foreignObject').forEach((n) => n.remove());

  // Normalize text font & ink color
  svg.querySelectorAll('text').forEach((textEl) => {
    textEl.style.fontFamily = "'Patrick Hand', 'Comic Sans MS', cursive, sans-serif";
    textEl.setAttribute('fill', theme.ink);
    textEl.style.fill = theme.ink;
  });

  // Replace hardcoded black strokes & white fills (e.g. Donut hole, axes, legend border)
  svg.querySelectorAll('path, line, rect, circle').forEach((el) => {
    const svgEl = el as SVGElement;
    const strokeAttr = svgEl.getAttribute('stroke');
    const styleStroke = svgEl.style.stroke;
    if (strokeAttr === 'black' || strokeAttr === '#000' || strokeAttr === '#000000') {
      svgEl.setAttribute('stroke', theme.ink);
    }
    if (styleStroke === 'black' || styleStroke === 'rgb(0, 0, 0)' || styleStroke === '#000') {
      svgEl.style.stroke = theme.ink;
    }

    const fillAttr = svgEl.getAttribute('fill');
    const styleFill = svgEl.style.fill;
    if (fillAttr === 'white' || fillAttr === '#fff' || fillAttr === '#ffffff') {
      svgEl.setAttribute('fill', theme.cardBg);
    }
    if (styleFill === 'white' || styleFill === 'rgb(255, 255, 255)' || styleFill === '#fff') {
      svgEl.style.fill = theme.cardBg;
    }
  });

  opts.postProcess?.(svg);

  // Ensure <defs> exists and inject embedded font + dot pattern + clip path
  let defs = svg.querySelector('defs');
  if (!defs) {
    defs = doc.createElementNS(SVG_NS, 'defs');
    svg.insertBefore(defs, svg.firstChild);
  }

  const styleEl = doc.createElementNS(SVG_NS, 'style');
  styleEl.textContent = `
    ${getEmbeddedFontCss()}
    svg { font-family: 'Patrick Hand', 'Comic Sans MS', cursive, sans-serif; }
    text { font-family: 'Patrick Hand', 'Comic Sans MS', cursive, sans-serif !important; }
    .rv-footer {
      font-family: 'Patrick Hand', 'Comic Sans MS', cursive, sans-serif;
      font-size: 13px;
      fill: ${theme.mutedInk};
    }
  `;
  defs.appendChild(styleEl);

  const pattern = doc.createElementNS(SVG_NS, 'pattern');
  pattern.setAttribute('id', patternId);
  pattern.setAttribute('width', '16');
  pattern.setAttribute('height', '16');
  pattern.setAttribute('patternUnits', 'userSpaceOnUse');
  const dot = doc.createElementNS(SVG_NS, 'circle');
  dot.setAttribute('cx', '8');
  dot.setAttribute('cy', '8');
  dot.setAttribute('r', '1.05');
  dot.setAttribute('fill', theme.dotColor);
  dot.setAttribute('opacity', '0.85');
  pattern.appendChild(dot);
  defs.appendChild(pattern);

  const clipPath = doc.createElementNS(SVG_NS, 'clipPath');
  clipPath.setAttribute('id', clipId);
  const clipShape = doc.createElementNS(SVG_NS, 'path');
  clipShape.setAttribute('d', cardPath);
  clipPath.appendChild(clipShape);
  defs.appendChild(clipPath);

  // Insert paper-notebook card layers behind the chart (offset shadow -> bg -> dot grid -> outline)
  const firstLayer = svg.firstChild;
  const shadow = doc.createElementNS(SVG_NS, 'path');
  shadow.setAttribute('d', shadowPath);
  shadow.setAttribute('fill', theme.cardShadow);

  const bg = doc.createElementNS(SVG_NS, 'path');
  bg.setAttribute('d', cardPath);
  bg.setAttribute('fill', theme.cardBg);

  const dots = doc.createElementNS(SVG_NS, 'rect');
  dots.setAttribute('x', String(CARD_X));
  dots.setAttribute('y', String(CARD_Y));
  dots.setAttribute('width', String(CARD_W));
  dots.setAttribute('height', String(cardH));
  dots.setAttribute('fill', `url(#${patternId})`);
  dots.setAttribute('clip-path', `url(#${clipId})`);

  const border = doc.createElementNS(SVG_NS, 'path');
  border.setAttribute('d', cardPath);
  border.setAttribute('fill', 'none');
  border.setAttribute('stroke', theme.ink);
  border.setAttribute('stroke-width', '2');
  border.setAttribute('stroke-linecap', 'round');
  border.setAttribute('stroke-linejoin', 'round');

  // Insert after <defs> if <defs> was first, otherwise at top
  const insertAnchor = defs.nextSibling ?? firstLayer;
  svg.insertBefore(shadow, insertAnchor);
  svg.insertBefore(bg, insertAnchor);
  svg.insertBefore(dots, insertAnchor);
  svg.insertBefore(border, insertAnchor);

  // Footer labels matching grass & activity cards
  const footerY = height - 34;
  const updatedText = doc.createElementNS(SVG_NS, 'text');
  updatedText.setAttribute('x', '48');
  updatedText.setAttribute('y', String(footerY));
  updatedText.setAttribute('class', 'rv-footer');
  updatedText.setAttribute('fill', theme.mutedInk);
  updatedText.style.fill = theme.mutedInk;
  updatedText.textContent = formatUpdatedDate(opts.updatedAt);
  svg.appendChild(updatedText);

  const rightText = doc.createElementNS(SVG_NS, 'text');
  rightText.setAttribute('x', String(width - 48));
  rightText.setAttribute('y', String(footerY));
  rightText.setAttribute('text-anchor', 'end');
  rightText.setAttribute('class', 'rv-footer');
  rightText.setAttribute('fill', theme.mutedInk);
  rightText.style.fill = theme.mutedInk;
  rightText.textContent = opts.footerRight;
  svg.appendChild(rightText);

  return svg.outerHTML;
}

export function renderLanguagesDonutSvg(
  data: ContributionData,
  options: RoughVizRenderOptions,
): string {
  const { dom, roughViz } = ensureRoughViz();
  const doc = dom.window.document;
  doc.body.innerHTML = '';

  const theme = PALETTES[options.palette][options.theme];
  const width = CARD_WIDTH;
  const height = 368;
  const id = `rv-donut-${options.theme}`;

  const el = doc.createElement('div');
  el.id = id;
  el.setAttribute('data-width', String(width));
  el.setAttribute('data-height', String(height));
  doc.body.appendChild(el);

  const series = buildLanguageSeries(data.languages);
  const donutTitle = options.title;

  // Give Donut a comfortable left-side canvas; we draw a balanced, unclipped legend card beside it
  new roughViz.Donut({
    element: `#${id}`,
    title: donutTitle,
    titleFontSize: '1.65rem',
    data: series,
    colors: theme.donutColors,
    fillStyle: 'hachure',
    fillWeight: 1.9,
    innerStrokeWidth: 1.15,
    strokeWidth: 1.65,
    roughness: 1.55,
    bowing: 0.8,
    font: 'Patrick Hand',
    legend: false,
    interactive: false,
    margin: { top: 68, right: 320, bottom: 54, left: 60 },
  });

  return finalizeCardSvg(doc, el, {
    width,
    height,
    idPrefix: 'languages',
    themeMode: options.theme,
    theme,
    title: donutTitle,
    footerRight: 'roughViz.Donut · public repos',
    updatedAt: data.generatedAt,
    postProcess(svg) {
      // Re-center title across full 880px card width
      svg.querySelectorAll('text').forEach((t) => {
        if (t.textContent?.trim() === donutTitle) {
          t.setAttribute('x', String(width / 2 - 60));
          t.setAttribute('text-anchor', 'middle');
        }
      });

      // Build balanced legend panel on the right side of the card
      const legendX = 528;
      const legendW = 286;
      const rowH = 30;
      const padY = 18;
      const legendH = padY * 2 + series.labels.length * rowH;
      const legendY = Math.round((height - legendH) / 2 + 8);

      const legendGroup = doc.createElementNS(SVG_NS, 'g');
      const boxPath = roundedRectPath(legendX, legendY, legendW, legendH, 12);

      const boxFill = doc.createElementNS(SVG_NS, 'path');
      boxFill.setAttribute('d', boxPath);
      boxFill.setAttribute('fill', theme.cardBg);
      boxFill.setAttribute('stroke', theme.ink);
      boxFill.setAttribute('stroke-width', '1.5');
      boxFill.setAttribute('stroke-linejoin', 'round');
      legendGroup.appendChild(boxFill);

      series.labels.forEach((label, idx) => {
        const y = legendY + padY + idx * rowH;
        const color = theme.donutColors[idx % theme.donutColors.length];

        const swatch = doc.createElementNS(SVG_NS, 'rect');
        swatch.setAttribute('x', String(legendX + 18));
        swatch.setAttribute('y', String(y + 2));
        swatch.setAttribute('width', '20');
        swatch.setAttribute('height', '14');
        swatch.setAttribute('rx', '4');
        swatch.setAttribute('fill', color);
        swatch.setAttribute('stroke', theme.ink);
        swatch.setAttribute('stroke-width', '1.2');
        legendGroup.appendChild(swatch);

        const text = doc.createElementNS(SVG_NS, 'text');
        text.setAttribute('x', String(legendX + 48));
        text.setAttribute('y', String(y + 14));
        text.setAttribute('fill', theme.ink);
        text.style.fill = theme.ink;
        text.style.fontSize = '15.5px';
        text.style.fontFamily = "'Patrick Hand', 'Comic Sans MS', cursive, sans-serif";
        text.textContent = label;
        legendGroup.appendChild(text);
      });

      svg.appendChild(legendGroup);
    },
  });
}

export function renderMonthlyBarSvg(
  data: ContributionData,
  options: RoughVizRenderOptions,
): string {
  const { dom, roughViz } = ensureRoughViz();
  const doc = dom.window.document;
  doc.body.innerHTML = '';

  const theme = PALETTES[options.palette][options.theme];
  const width = CARD_WIDTH;
  const height = 356;
  const id = `rv-bar-${options.theme}`;

  const el = doc.createElement('div');
  el.id = id;
  el.setAttribute('data-width', String(width));
  el.setAttribute('data-height', String(height));
  doc.body.appendChild(el);

  const series = buildMonthlySeries(data);
  const fullTitle = `${options.title} (Total: ${data.totalContributions.toLocaleString('en-US')})`;

  new roughViz.Bar({
    element: `#${id}`,
    title: fullTitle,
    titleFontSize: '1.65rem',
    data: series,
    color: theme.levels[2].fill,
    stroke: theme.ink,
    strokeWidth: 1.4,
    fillStyle: 'hachure',
    fillWeight: 1.6,
    innerStrokeWidth: 1.0,
    roughness: 1.75,
    axisRoughness: 0.9,
    axisStrokeWidth: 1.2,
    axisFontSize: '0.9rem',
    labelFontSize: '0.95rem',
    padding: 0.22,
    font: 'Patrick Hand',
    interactive: false,
    yLabel: 'Contributions',
    margin: { top: 68, right: 44, bottom: 78, left: 82 },
  });

  return finalizeCardSvg(doc, el, {
    width,
    height,
    idPrefix: 'monthly',
    themeMode: options.theme,
    theme,
    title: fullTitle,
    footerRight: 'roughViz.Bar · last 12 months',
    updatedAt: data.generatedAt,
    postProcess(svg) {
      svg.querySelectorAll(`.xAxis${id} text`).forEach((txt) => {
        txt.setAttribute('transform', 'translate(0, 4)');
        (txt as SVGElement).style.textAnchor = 'middle';
      });
    },
  });
}
