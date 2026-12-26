import { createRequire } from 'node:module';
import type { Drawable } from 'roughjs/bin/core.js';
import type { RoughGenerator } from 'roughjs/bin/generator.js';
import type { ContributionData } from './fetch.js';
import { getEmbeddedFontCss } from './font.js';
import { PALETTES, type PaletteName, type ThemeMode, type ThemePalette } from './palettes.js';

const require = createRequire(import.meta.url);
const rough = require('roughjs') as { generator: () => RoughGenerator };

export interface ActivityRenderOptions {
  title: string;
  palette: PaletteName;
  theme: ThemeMode;
}

const WIDTH = 880;
const HEIGHT = 296;
const CHART_LEFT = 64;
const CHART_RIGHT = 828;
const CHART_TOP = 108;
const CHART_BOTTOM = 224;
const CHART_W = CHART_RIGHT - CHART_LEFT;
const CHART_H = CHART_BOTTOM - CHART_TOP;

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

const generator = rough.generator();

function escapeXml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

function compactPathData(d: string): string {
  return d.replace(/-?\d+\.\d+/g, (num) => Number.parseFloat(num).toFixed(1));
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

function drawableToSvgPaths(drawable: Drawable, extraAttrs = ''): string {
  const paths = generator.toPaths(drawable);
  return paths
    .map((p) => {
      const fill = p.fill && p.fill !== 'none' ? p.fill : 'none';
      const stroke = p.stroke && p.stroke !== 'none' ? p.stroke : 'none';
      const strokeWidth = p.strokeWidth ? ` stroke-width="${p.strokeWidth.toFixed(1)}"` : '';
      return `<path d="${compactPathData(p.d)}" fill="${fill}" stroke="${stroke}"${strokeWidth} stroke-linecap="round" stroke-linejoin="round"${extraAttrs}/>`;
    })
    .join('');
}

function computeNiceMax(rawMax: number): number {
  if (rawMax <= 4) return 4;
  const roughStep = rawMax / 4;
  const magnitude = Math.pow(10, Math.floor(Math.log10(roughStep)));
  const normalized = roughStep / magnitude;
  let niceStep = magnitude;
  if (normalized <= 1) niceStep = 1 * magnitude;
  else if (normalized <= 2) niceStep = 2 * magnitude;
  else if (normalized <= 2.5) niceStep = 2.5 * magnitude;
  else if (normalized <= 5) niceStep = 5 * magnitude;
  else niceStep = 10 * magnitude;
  return Math.ceil(rawMax / niceStep) * niceStep;
}

function formatShortDate(dateStr: string): string {
  const monthIdx = Number.parseInt(dateStr.slice(5, 7), 10) - 1;
  const day = Number.parseInt(dateStr.slice(8, 10), 10);
  return `${MONTH_NAMES[monthIdx]} ${day}`;
}

function formatUpdatedDate(iso: string): string {
  const date = new Date(iso);
  const month = MONTH_NAMES[date.getUTCMonth()];
  const day = date.getUTCDate();
  const year = date.getUTCFullYear();
  return `Updated ${month} ${day}, ${year}`;
}

function renderStatBadge(
  x: number,
  y: number,
  width: number,
  height: number,
  label: string,
  value: string,
  fillColor: string,
  palette: ThemePalette,
  seed: number,
  delayMs: number,
): string {
  const boxPath = roundedRectPath(x, y, width, height, 10);
  const fillBg = `<path d="${boxPath}" fill="${fillColor}" opacity="0.92"/>`;
  const sketchyBorder = generator.path(boxPath, {
    seed,
    roughness: 1.1,
    bowing: 0.9,
    stroke: palette.ink,
    strokeWidth: 1.45,
    fill: 'none',
  });

  const cx = x + width / 2;
  return `<g class="badge" style="animation-delay:${delayMs}ms">
    ${fillBg}
    ${drawableToSvgPaths(sketchyBorder)}
    <text x="${cx}" y="${y + 15}" text-anchor="middle" class="badge-label">${escapeXml(label)}</text>
    <text x="${cx}" y="${y + 34}" text-anchor="middle" class="badge-value">${escapeXml(value)}</text>
  </g>`;
}

export function renderActivitySvg(data: ContributionData, options: ActivityRenderOptions): string {
  const theme = PALETTES[options.palette][options.theme];
  const fontCss = getEmbeddedFontCss();
  const patternId = `activity-dot-grid-${options.theme}`;
  const clipId = `activity-card-clip-${options.theme}`;
  const areaGradId = `activity-area-grad-${options.theme}`;

  // Aggregate weekly totals
  const weeklyPoints = data.weeks.map((week, idx) => {
    const total = week.days.reduce((sum, d) => sum + d.count, 0);
    const startDate = week.days[0]?.date ?? '';
    return { idx, total, startDate };
  });

  const weekCount = Math.max(1, weeklyPoints.length);
  const totalSum = weeklyPoints.reduce((s, w) => s + w.total, 0);
  const avgPerWeek = totalSum / weekCount;
  const activeWeeks = weeklyPoints.filter((w) => w.total > 0).length;

  let peakPoint = weeklyPoints[0] ?? { idx: 0, total: 0, startDate: '' };
  for (const pt of weeklyPoints) {
    if (pt.total >= peakPoint.total) {
      peakPoint = pt;
    }
  }

  const yMax = computeNiceMax(peakPoint.total);
  const lineColor = theme.levels[3].stroke;
  const lineFillColor = theme.levels[2].fill;
  const dotFillColor = theme.levels[3].fill;
  const peakColor = options.theme === 'light' ? theme.levels[4].fill : theme.levels[4].fill;

  // Card frame (matching grass SVG dimensions & notebook style)
  const cardX = 12;
  const cardY = 12;
  const cardW = WIDTH - 30;
  const cardH = HEIGHT - 30;
  const cardPath = roundedRectPath(cardX, cardY, cardW, cardH, 18);
  const shadowPath = roundedRectPath(cardX + 6, cardY + 6, cardW, cardH, 18);

  const cardBorder = generator.path(cardPath, {
    seed: 501,
    roughness: 1.25,
    bowing: 1.0,
    stroke: theme.ink,
    strokeWidth: 2.0,
    fill: 'none',
  });

  // Hand-drawn wavy marker underline beneath title
  const approxTitleWidth = Math.min(340, Math.max(150, options.title.length * 12.2));
  const underlineStartX = 40;
  const underlineEndX = underlineStartX + approxTitleWidth;
  const underlineY = 67;
  const midX1 = underlineStartX + approxTitleWidth * 0.33;
  const underlineD = `M ${underlineStartX} ${underlineY} Q ${midX1.toFixed(1)} ${
    underlineY + 4
  } ${(underlineStartX + approxTitleWidth * 0.5).toFixed(1)} ${underlineY - 1} T ${underlineEndX.toFixed(
    1,
  )} ${underlineY + 1}`;
  const underlineLength = Math.ceil(approxTitleWidth * 1.15);

  // Header stat badges
  const badgesSvg = [
    renderStatBadge(
      468,
      30,
      116,
      42,
      'WEEKLY AVG',
      `${avgPerWeek.toFixed(1)}/w`,
      theme.badgeFills[0],
      theme,
      601,
      80,
    ),
    renderStatBadge(
      596,
      30,
      112,
      42,
      'PEAK WEEK',
      `${peakPoint.total}`,
      theme.badgeFills[1],
      theme,
      602,
      160,
    ),
    renderStatBadge(
      720,
      30,
      112,
      42,
      'ACTIVE WKS',
      `${activeWeeks}/${weekCount}`,
      theme.badgeFills[2],
      theme,
      603,
      240,
    ),
  ].join('\n  ');

  // Y-axis gridlines & labels (4 intervals: 0, 25%, 50%, 75%, 100%)
  const yTicks = [0, 0.25, 0.5, 0.75, 1];
  const gridlinesSvg = yTicks
    .map((ratio, i) => {
      const y = CHART_BOTTOM - ratio * CHART_H;
      const val = Math.round(yMax * ratio);
      const isBaseline = i === 0;
      const line = generator.line(CHART_LEFT, y, CHART_RIGHT, y, {
        seed: 700 + i,
        roughness: isBaseline ? 0.95 : 0.65,
        stroke: isBaseline ? theme.mutedInk : theme.dotColor,
        strokeWidth: isBaseline ? 1.4 : 1.0,
        disableMultiStroke: true,
      });
      const dashAttr = isBaseline ? '' : ' stroke-dasharray="4 4"';
      return `${drawableToSvgPaths(line, dashAttr)}
      <text x="${CHART_LEFT - 10}" y="${(y + 4).toFixed(1)}" text-anchor="end" class="axis-label">${val}</text>`;
    })
    .join('\n  ');

  // Plot coordinates
  const coords: Array<[number, number]> = weeklyPoints.map((pt, i) => {
    const x =
      weekCount > 1
        ? CHART_LEFT + (i / (weekCount - 1)) * CHART_W
        : CHART_LEFT + CHART_W / 2;
    const y = CHART_BOTTOM - (pt.total / yMax) * CHART_H;
    return [x, y];
  });

  // Area fill polygon under polyline
  const areaPathD =
    coords.length > 0
      ? [
          `M ${coords[0][0].toFixed(1)} ${CHART_BOTTOM.toFixed(1)}`,
          ...coords.map(([x, y]) => `L ${x.toFixed(1)} ${y.toFixed(1)}`),
          `L ${coords[coords.length - 1][0].toFixed(1)} ${CHART_BOTTOM.toFixed(1)}`,
          'Z',
        ].join(' ')
      : '';

  // Estimate polyline length for draw-in animation
  let approxLineLen = 0;
  for (let i = 1; i < coords.length; i++) {
    const dx = coords[i][0] - coords[i - 1][0];
    const dy = coords[i][1] - coords[i - 1][1];
    approxLineLen += Math.hypot(dx, dy);
  }
  const dashLen = Math.max(400, Math.ceil(approxLineLen * 1.25));

  // Hand-drawn polyline (single clean sketchy stroke so dashoffset animation draws smoothly)
  const roughLine = generator.linearPath(coords, {
    seed: 808,
    roughness: 0.72,
    bowing: 0.65,
    stroke: lineColor,
    strokeWidth: 2.6,
    disableMultiStroke: true,
  });

  // Data point dots
  const dotsSvg = coords
    .map(([x, y], i) => {
      const pt = weeklyPoints[i];
      const isPeak = i === peakPoint.idx && peakPoint.total > 0;
      const delayMs = 220 + i * 16;

      if (isPeak) {
        const ring = generator.circle(x, y, 11.5, {
          seed: 950,
          roughness: 1.0,
          stroke: theme.ink,
          strokeWidth: 1.6,
          fill: peakColor,
          fillStyle: 'solid',
          disableMultiStroke: true,
        });
        return `<g class="dot" style="animation-delay:${delayMs}ms">${drawableToSvgPaths(ring)}</g>`;
      }

      if (pt.total === 0) {
        return `<circle class="dot" style="animation-delay:${delayMs}ms" cx="${x.toFixed(
          1,
        )}" cy="${y.toFixed(1)}" r="2.2" fill="${theme.cardBg}" stroke="${theme.mutedInk}" stroke-width="1.1"/>`;
      }

      return `<circle class="dot" style="animation-delay:${delayMs}ms" cx="${x.toFixed(
        1,
      )}" cy="${y.toFixed(1)}" r="3.4" fill="${dotFillColor}" stroke="${lineColor}" stroke-width="1.3"/>`;
    })
    .join('\n  ');

  // Peak callout pill tag
  let peakCalloutSvg = '';
  if (peakPoint.total > 0 && coords[peakPoint.idx]) {
    const [px, py] = coords[peakPoint.idx];
    const labelText = `Peak: ${peakPoint.total} (${formatShortDate(peakPoint.startDate)})`;
    const pillW = Math.max(106, labelText.length * 6.8 + 18);
    const pillH = 22;
    const placeLeft = px + pillW + 16 > CHART_RIGHT;
    const pillX = placeLeft
      ? Math.max(CHART_LEFT + 4, px - pillW - 10)
      : Math.min(CHART_RIGHT - pillW - 4, px + 10);
    const pillY = Math.max(CHART_TOP - 22, Math.min(CHART_BOTTOM - pillH - 8, py - pillH / 2 - 4));
    const pillPath = roundedRectPath(pillX, pillY, pillW, pillH, 8);
    const pillBorder = generator.path(pillPath, {
      seed: 960,
      roughness: 0.9,
      stroke: theme.ink,
      strokeWidth: 1.25,
      fill: 'none',
      disableMultiStroke: true,
    });
    const connectorX = placeLeft ? pillX + pillW : pillX;
    const connectorY = pillY + pillH / 2;

    peakCalloutSvg = `<g class="callout">
      <line x1="${px.toFixed(1)}" y1="${py.toFixed(1)}" x2="${connectorX.toFixed(
        1,
      )}" y2="${connectorY.toFixed(1)}" stroke="${theme.ink}" stroke-width="1.2" stroke-dasharray="2.5 2.5" opacity="0.7"/>
      <path d="${pillPath}" fill="${theme.badgeFills[1]}" opacity="0.96"/>
      ${drawableToSvgPaths(pillBorder)}
      <text x="${(pillX + pillW / 2).toFixed(1)}" y="${(pillY + 15).toFixed(
        1,
      )}" text-anchor="middle" class="callout-label">${escapeXml(labelText)}</text>
    </g>`;
  }

  // X-axis month labels
  const monthLabels: string[] = [];
  let lastMonth = -1;
  let lastMonthX = -100;
  weeklyPoints.forEach((pt, i) => {
    if (!pt.startDate) return;
    const monthIdx = Number.parseInt(pt.startDate.slice(5, 7), 10) - 1;
    const x = coords[i][0];
    if (monthIdx !== lastMonth && x - lastMonthX >= 36) {
      monthLabels.push(
        `<text x="${x.toFixed(1)}" y="${CHART_BOTTOM + 18}" text-anchor="middle" class="axis-label">${MONTH_NAMES[monthIdx]}</text>`,
      );
      lastMonth = monthIdx;
      lastMonthX = x;
    }
  });

  // Footer
  const updatedText = formatUpdatedDate(data.generatedAt);

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}" viewBox="0 0 ${WIDTH} ${HEIGHT}" role="img" aria-label="${escapeXml(
    `${options.title}: ${avgPerWeek.toFixed(1)} average weekly contributions, peak ${peakPoint.total}`,
  )}">
  <title>${escapeXml(options.title)}</title>
  <defs>
    <style>
      ${fontCss}

      .title-text {
        font-family: 'Patrick Hand', 'Comic Sans MS', 'Chalkboard SE', cursive, sans-serif;
        font-size: 29px;
        fill: ${theme.ink};
        letter-spacing: 0.4px;
      }
      .badge-label {
        font-family: 'Patrick Hand', 'Comic Sans MS', cursive, sans-serif;
        font-size: 11px;
        fill: ${theme.mutedInk};
        letter-spacing: 0.7px;
      }
      .badge-value {
        font-family: 'Patrick Hand', 'Comic Sans MS', cursive, sans-serif;
        font-size: 19px;
        fill: ${theme.ink};
      }
      .axis-label {
        font-family: 'Patrick Hand', 'Comic Sans MS', cursive, sans-serif;
        font-size: 12.5px;
        fill: ${theme.mutedInk};
      }
      .callout-label {
        font-family: 'Patrick Hand', 'Comic Sans MS', cursive, sans-serif;
        font-size: 12.5px;
        fill: ${theme.ink};
      }
      .footer-label {
        font-family: 'Patrick Hand', 'Comic Sans MS', cursive, sans-serif;
        font-size: 13px;
        fill: ${theme.mutedInk};
      }

      .title-underline {
        stroke-dasharray: ${underlineLength};
        stroke-dashoffset: ${underlineLength};
        animation: drawLine 0.85s cubic-bezier(0.22, 1, 0.36, 1) 0.15s forwards;
      }
      .badge {
        opacity: 0;
        animation: fadeRise 0.45s cubic-bezier(0.22, 1, 0.36, 1) forwards;
      }
      .area-fill {
        opacity: 0;
        animation: fadeIn 0.7s ease-out 0.35s forwards;
      }
      .chart-line {
        stroke-dasharray: ${dashLen};
        stroke-dashoffset: ${dashLen};
        animation: drawLine 1.15s cubic-bezier(0.22, 1, 0.36, 1) 0.18s forwards;
      }
      .dot {
        opacity: 0;
        animation: fadeIn 0.3s ease-out forwards;
      }
      .callout {
        opacity: 0;
        animation: fadeRise 0.45s cubic-bezier(0.22, 1, 0.36, 1) 1.0s forwards;
      }

      @keyframes drawLine {
        to {
          stroke-dashoffset: 0;
        }
      }
      @keyframes fadeRise {
        from {
          opacity: 0;
          transform: translateY(4px);
        }
        to {
          opacity: 1;
          transform: translateY(0);
        }
      }
      @keyframes fadeIn {
        from {
          opacity: 0;
        }
        to {
          opacity: 1;
        }
      }

      @media (prefers-reduced-motion: reduce) {
        .title-underline,
        .chart-line {
          stroke-dashoffset: 0;
          animation: none;
        }
        .badge,
        .area-fill,
        .dot,
        .callout {
          opacity: 1;
          animation: none;
        }
      }
    </style>
    <pattern id="${patternId}" width="16" height="16" patternUnits="userSpaceOnUse">
      <circle cx="8" cy="8" r="1.05" fill="${theme.dotColor}" opacity="0.85"/>
    </pattern>
    <clipPath id="${clipId}">
      <path d="${cardPath}"/>
    </clipPath>
    <linearGradient id="${areaGradId}" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="${lineFillColor}" stop-opacity="${options.theme === 'light' ? '0.48' : '0.38'}"/>
      <stop offset="100%" stop-color="${lineFillColor}" stop-opacity="0.03"/>
    </linearGradient>
  </defs>

  <!-- Pop offset card shadow -->
  <path d="${shadowPath}" fill="${theme.cardShadow}"/>

  <!-- Paper notebook card background -->
  <path d="${cardPath}" fill="${theme.cardBg}"/>
  <rect x="${cardX}" y="${cardY}" width="${cardW}" height="${cardH}" fill="url(#${patternId})" clip-path="url(#${clipId})"/>

  <!-- Hand-drawn card outline -->
  ${drawableToSvgPaths(cardBorder)}

  <!-- Header: Title + Marker Underline -->
  <path class="title-underline" d="${underlineD}" fill="none" stroke="${theme.accent}" stroke-width="7" stroke-linecap="round" opacity="0.65"/>
  <text x="40" y="59" class="title-text">${escapeXml(options.title)}</text>

  <!-- Header: Summary Stat Badges -->
  ${badgesSvg}

  <!-- Y-Axis Gridlines & Labels -->
  ${gridlinesSvg}

  <!-- Marker Area Fill -->
  ${areaPathD ? `<path class="area-fill" d="${areaPathD}" fill="url(#${areaGradId})"/>` : ''}

  <!-- Hand-drawn Weekly Activity Line -->
  ${drawableToSvgPaths(roughLine, ' class="chart-line"')}

  <!-- Weekly Dots -->
  ${dotsSvg}

  <!-- Peak Callout -->
  ${peakCalloutSvg}

  <!-- X-Axis Month Labels -->
  ${monthLabels.join('\n  ')}

  <!-- Footer -->
  <text x="56" y="264" class="footer-label">${escapeXml(updatedText)}</text>
  <text x="${CHART_RIGHT}" y="264" text-anchor="end" class="footer-label">${weekCount} weeks · weekly contributions</text>
</svg>
`;
}
