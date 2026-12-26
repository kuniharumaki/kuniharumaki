import { createRequire } from 'node:module';
import type { Drawable } from 'roughjs/bin/core.js';
import type { RoughGenerator } from 'roughjs/bin/generator.js';
import type { ContributionData, ContributionLevel } from './fetch.js';
import { getEmbeddedFontCss } from './font.js';
import { PALETTES, type PaletteName, type ThemeMode, type ThemePalette } from './palettes.js';

const require = createRequire(import.meta.url);
const rough = require('roughjs') as { generator: () => RoughGenerator };

export interface RenderOptions {
  title: string;
  palette: PaletteName;
  theme: ThemeMode;
}

const WIDTH = 880;
const HEIGHT = 296;
const GRID_X = 56;
const GRID_Y = 114;
const CELL_SIZE = 11.4;
const CELL_STEP = 14.6;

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

function escapeXml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

function hashSeed(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return Math.abs(hash) % 100000 + 1;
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

const generator = rough.generator();

function compactPathData(d: string): string {
  return d.replace(/-?\d+\.\d+/g, (num) => Number.parseFloat(num).toFixed(1));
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

function renderCell(
  x: number,
  y: number,
  size: number,
  level: ContributionLevel,
  seed: number,
  palette: ThemePalette,
): string {
  const style = palette.levels[level];

  if (level === 0) {
    const emptyBox = generator.rectangle(x, y, size, size, {
      seed,
      roughness: 0.75,
      bowing: 0.8,
      fill: style.fill,
      fillStyle: 'solid',
      stroke: style.stroke,
      strokeWidth: 0.9,
      disableMultiStroke: true,
    });
    return drawableToSvgPaths(emptyBox);
  }

  // Soft marker base + crayon hachure texture + sketchy pen outline
  const baseRect = `<rect x="${(x + 0.5).toFixed(1)}" y="${(y + 0.5).toFixed(1)}" width="${(
    size - 1
  ).toFixed(1)}" height="${(size - 1).toFixed(1)}" rx="2.6" fill="${style.fill}" opacity="0.92"/>`;

  const sketch = generator.rectangle(x, y, size, size, {
    seed,
    roughness: 1.05,
    bowing: 1.0,
    fill: style.hachure,
    fillStyle: 'hachure',
    fillWeight: 1.15,
    hachureAngle: -42 + ((seed % 16) - 8),
    hachureGap: level >= 3 ? 3.1 : 3.8,
    stroke: style.stroke,
    strokeWidth: level >= 3 ? 1.2 : 1.05,
    disableMultiStroke: level < 3,
  });

  return baseRect + drawableToSvgPaths(sketch);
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
    disableMultiStroke: false,
  });

  const cx = x + width / 2;

  return `<g class="badge" style="animation-delay:${delayMs}ms">
    ${fillBg}
    ${drawableToSvgPaths(sketchyBorder)}
    <text x="${cx}" y="${y + 15}" text-anchor="middle" class="badge-label">${escapeXml(label)}</text>
    <text x="${cx}" y="${y + 34}" text-anchor="middle" class="badge-value">${escapeXml(value)}</text>
  </g>`;
}

function formatUpdatedDate(iso: string): string {
  const date = new Date(iso);
  const month = MONTH_NAMES[date.getUTCMonth()];
  const day = date.getUTCDate();
  const year = date.getUTCFullYear();
  return `Updated ${month} ${day}, ${year}`;
}

export function renderContributionSvg(data: ContributionData, options: RenderOptions): string {
  const theme = PALETTES[options.palette][options.theme];
  const fontCss = getEmbeddedFontCss();
  const patternId = `dot-grid-${options.theme}`;
  const clipId = `card-clip-${options.theme}`;

  // Card frame with pop offset shadow
  const cardX = 12;
  const cardY = 12;
  const cardW = WIDTH - 30;
  const cardH = HEIGHT - 30;
  const cardPath = roundedRectPath(cardX, cardY, cardW, cardH, 18);
  const shadowPath = roundedRectPath(cardX + 6, cardY + 6, cardW, cardH, 18);

  const cardBorder = generator.path(cardPath, {
    seed: 101,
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
  const midX2 = underlineStartX + approxTitleWidth * 0.67;
  const underlineD = `M ${underlineStartX} ${underlineY} Q ${midX1.toFixed(1)} ${
    underlineY + 4
  } ${(underlineStartX + approxTitleWidth * 0.5).toFixed(1)} ${underlineY - 1} T ${underlineEndX.toFixed(
    1,
  )} ${underlineY + 1}`;
  const underlineLength = Math.ceil(approxTitleWidth * 1.15);

  // Subtle decorative divider line above footer
  const footerLine = generator.line(42, 236, WIDTH - 48, 236, {
    seed: 202,
    roughness: 1.1,
    stroke: theme.dotColor,
    strokeWidth: 1.2,
    disableMultiStroke: true,
  });

  // Stat badges (right side of header)
  const badgesSvg = [
    renderStatBadge(
      468,
      30,
      116,
      42,
      'TOTAL (1Y)',
      data.totalContributions.toLocaleString('en-US'),
      theme.badgeFills[0],
      theme,
      301,
      80,
    ),
    renderStatBadge(
      596,
      30,
      112,
      42,
      'STREAK',
      `${data.currentStreak}d`,
      theme.badgeFills[1],
      theme,
      302,
      160,
    ),
    renderStatBadge(
      720,
      30,
      112,
      42,
      'LONGEST',
      `${data.longestStreak}d`,
      theme.badgeFills[2],
      theme,
      303,
      240,
    ),
  ].join('\n  ');

  // Month labels
  const monthLabels: string[] = [];
  let lastMonth = -1;
  let lastMonthX = -100;

  data.weeks.forEach((week, weekIdx) => {
    const firstDay = week.days[0];
    if (!firstDay) return;
    const monthIdx = Number.parseInt(firstDay.date.slice(5, 7), 10) - 1;
    const x = GRID_X + weekIdx * CELL_STEP;
    if (monthIdx !== lastMonth && x - lastMonthX >= 30) {
      monthLabels.push(
        `<text x="${x.toFixed(1)}" y="${GRID_Y - 10}" class="axis-label">${MONTH_NAMES[monthIdx]}</text>`,
      );
      lastMonth = monthIdx;
      lastMonthX = x;
    }
  });

  // Weekday labels (Mon, Wed, Fri)
  const weekdayLabels = [
    { row: 1, text: 'Mon' },
    { row: 3, text: 'Wed' },
    { row: 5, text: 'Fri' },
  ]
    .map(({ row, text }) => {
      const y = GRID_Y + row * CELL_STEP + CELL_SIZE * 0.82;
      return `<text x="${GRID_X - 10}" y="${y.toFixed(1)}" text-anchor="end" class="axis-label">${text}</text>`;
    })
    .join('\n  ');

  // Contribution grid weeks
  const weeksSvg = data.weeks
    .map((week, weekIdx) => {
      const x = GRID_X + weekIdx * CELL_STEP;
      const delayMs = 60 + weekIdx * 18;
      const cells = week.days
        .map((day) => {
          const y = GRID_Y + day.weekday * CELL_STEP;
          const seed = hashSeed(day.date);
          return renderCell(x, y, CELL_SIZE, day.level, seed, theme);
        })
        .join('');
      return `<g class="week" style="animation-delay:${delayMs}ms">${cells}</g>`;
    })
    .join('\n  ');

  // Legend (Less [0][1][2][3][4] More)
  const legendStartX = 708;
  const legendY = 249;
  const legendCells = ([0, 1, 2, 3, 4] as ContributionLevel[])
    .map((lvl, idx) =>
      renderCell(legendStartX + idx * 16.5, legendY, 11.4, lvl, 900 + lvl * 17, theme),
    )
    .join('');

  const legendSvg = `<g class="legend">
    <text x="${legendStartX - 10}" y="${legendY + 9.5}" text-anchor="end" class="footer-label">Less</text>
    ${legendCells}
    <text x="${legendStartX + 5 * 16.5 + 6}" y="${legendY + 9.5}" class="footer-label">More</text>
  </g>`;

  const updatedText = formatUpdatedDate(data.generatedAt);

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}" viewBox="0 0 ${WIDTH} ${HEIGHT}" role="img" aria-label="${escapeXml(
    `${options.title}: ${data.totalContributions} contributions in the last year`,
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
        font-size: 13px;
        fill: ${theme.mutedInk};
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
      .week {
        opacity: 0;
        animation: popWave 0.42s ease-out forwards;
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
      @keyframes popWave {
        from {
          opacity: 0;
        }
        to {
          opacity: 1;
        }
      }

      @media (prefers-reduced-motion: reduce) {
        .title-underline {
          stroke-dashoffset: 0;
          animation: none;
        }
        .badge,
        .week {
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

  <!-- Graph Axes -->
  ${monthLabels.join('\n  ')}
  ${weekdayLabels}

  <!-- Contribution Grass Cells -->
  ${weeksSvg}

  <!-- Footer -->
  ${drawableToSvgPaths(footerLine)}
  <text x="56" y="259" class="footer-label">${escapeXml(updatedText)}</text>
  ${legendSvg}
</svg>
`;
}
