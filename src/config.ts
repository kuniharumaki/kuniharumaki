import fs from 'node:fs';
import path from 'node:path';
import type { PaletteName } from './palettes.js';

export interface GrassConfig {
  username: string;
  title: string;
  activityTitle: string;
  languagesTitle: string;
  monthlyTitle: string;
  palette: PaletteName;
  outputDir: string;
  mock: boolean;
}

interface RawConfigFile {
  username?: string;
  title?: string;
  activityTitle?: string;
  languagesTitle?: string;
  monthlyTitle?: string;
  palette?: string;
  outputDir?: string;
}

const VALID_PALETTES = new Set<PaletteName>(['pop-green', 'candy', 'sunset']);

function parsePalette(value: string | undefined, fallback: PaletteName): PaletteName {
  if (!value) return fallback;
  if (VALID_PALETTES.has(value as PaletteName)) {
    return value as PaletteName;
  }
  throw new Error(
    `Unknown palette "${value}". Supported palettes: ${Array.from(VALID_PALETTES).join(', ')}`,
  );
}

export function loadConfig(argv: string[] = process.argv.slice(2)): GrassConfig {
  const configPath = path.resolve(process.cwd(), 'grass.config.json');
  let fileConfig: RawConfigFile = {};

  if (fs.existsSync(configPath)) {
    const raw = fs.readFileSync(configPath, 'utf8');
    fileConfig = JSON.parse(raw) as RawConfigFile;
  }

  const cliArgs: Record<string, string | boolean> = {};
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--mock') {
      cliArgs.mock = true;
    } else if (arg.startsWith('--') && i + 1 < argv.length) {
      const key = arg.slice(2);
      cliArgs[key] = argv[++i];
    }
  }

  const username =
    (cliArgs.username as string | undefined) ||
    process.env.GRASS_USERNAME ||
    process.env.GITHUB_REPOSITORY_OWNER ||
    fileConfig.username ||
    'kuniharumaki';

  const title =
    (cliArgs.title as string | undefined) ||
    process.env.GRASS_TITLE ||
    fileConfig.title ||
    `${username}'s Grass`;

  const activityTitle =
    (cliArgs['activity-title'] as string | undefined) ||
    process.env.GRASS_ACTIVITY_TITLE ||
    fileConfig.activityTitle ||
    'Weekly Activity';

  const languagesTitle =
    (cliArgs['languages-title'] as string | undefined) ||
    process.env.GRASS_LANGUAGES_TITLE ||
    fileConfig.languagesTitle ||
    'Languages (by repo bytes)';

  const monthlyTitle =
    (cliArgs['monthly-title'] as string | undefined) ||
    process.env.GRASS_MONTHLY_TITLE ||
    fileConfig.monthlyTitle ||
    'Monthly Contributions';

  const palette = parsePalette(
    (cliArgs.palette as string | undefined) || process.env.GRASS_PALETTE || fileConfig.palette,
    'pop-green',
  );

  const outputDir =
    (cliArgs.out as string | undefined) ||
    process.env.GRASS_OUTPUT_DIR ||
    fileConfig.outputDir ||
    'dist';

  const mock = Boolean(cliArgs.mock) || process.env.GRASS_MOCK === '1';

  return {
    username,
    title,
    activityTitle,
    languagesTitle,
    monthlyTitle,
    palette,
    outputDir,
    mock,
  };
}
