import fs from 'node:fs';
import path from 'node:path';
import { loadConfig } from './config.js';
import { fetchContributions, generateMockContributions } from './fetch.js';
import { renderContributionSvg } from './svg.js';

async function main(): Promise<void> {
  const config = loadConfig();

  console.log(
    `[pop-grass] Generating for @${config.username} (palette: ${config.palette}, mock: ${config.mock})`,
  );

  const data = config.mock
    ? generateMockContributions(config.username)
    : await fetchContributions(config.username);

  const outDir = path.resolve(process.cwd(), config.outputDir);
  fs.mkdirSync(outDir, { recursive: true });

  const lightSvg = renderContributionSvg(data, {
    title: config.title,
    palette: config.palette,
    theme: 'light',
  });
  const darkSvg = renderContributionSvg(data, {
    title: config.title,
    palette: config.palette,
    theme: 'dark',
  });

  const lightPath = path.join(outDir, 'grass-light.svg');
  const darkPath = path.join(outDir, 'grass-dark.svg');

  fs.writeFileSync(lightPath, lightSvg, 'utf8');
  fs.writeFileSync(darkPath, darkSvg, 'utf8');

  console.log(
    `[pop-grass] Stats: total=${data.totalContributions}, currentStreak=${data.currentStreak}d, longestStreak=${data.longestStreak}d`,
  );
  console.log(`[pop-grass] Wrote ${lightPath} (${(lightSvg.length / 1024).toFixed(1)} KB)`);
  console.log(`[pop-grass] Wrote ${darkPath} (${(darkSvg.length / 1024).toFixed(1)} KB)`);
}

main().catch((error) => {
  console.error('[pop-grass] Error:', error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
