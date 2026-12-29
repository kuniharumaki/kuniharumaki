import fs from 'node:fs';
import path from 'node:path';
import { renderActivitySvg } from './activity-svg.js';
import { loadConfig } from './config.js';
import { fetchContributions, generateMockContributions } from './fetch.js';
import { renderLanguagesDonutSvg, renderMonthlyBarSvg } from './roughviz-svg.js';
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

  const outputs: Array<{ filename: string; content: string }> = [
    {
      filename: 'grass-light.svg',
      content: renderContributionSvg(data, {
        title: config.title,
        palette: config.palette,
        theme: 'light',
      }),
    },
    {
      filename: 'grass-dark.svg',
      content: renderContributionSvg(data, {
        title: config.title,
        palette: config.palette,
        theme: 'dark',
      }),
    },
    {
      filename: 'activity-light.svg',
      content: renderActivitySvg(data, {
        title: config.activityTitle,
        palette: config.palette,
        theme: 'light',
      }),
    },
    {
      filename: 'activity-dark.svg',
      content: renderActivitySvg(data, {
        title: config.activityTitle,
        palette: config.palette,
        theme: 'dark',
      }),
    },
    {
      filename: 'languages-light.svg',
      content: renderLanguagesDonutSvg(data, {
        title: config.languagesTitle,
        palette: config.palette,
        theme: 'light',
      }),
    },
    {
      filename: 'languages-dark.svg',
      content: renderLanguagesDonutSvg(data, {
        title: config.languagesTitle,
        palette: config.palette,
        theme: 'dark',
      }),
    },
    {
      filename: 'monthly-light.svg',
      content: renderMonthlyBarSvg(data, {
        title: config.monthlyTitle,
        palette: config.palette,
        theme: 'light',
      }),
    },
    {
      filename: 'monthly-dark.svg',
      content: renderMonthlyBarSvg(data, {
        title: config.monthlyTitle,
        palette: config.palette,
        theme: 'dark',
      }),
    },
  ];

  console.log(
    `[pop-grass] Stats: total=${data.totalContributions}, currentStreak=${data.currentStreak}d, longestStreak=${data.longestStreak}d, languages=${data.languages.length}`,
  );

  for (const out of outputs) {
    const filePath = path.join(outDir, out.filename);
    fs.writeFileSync(filePath, out.content, 'utf8');
    console.log(`[pop-grass] Wrote ${filePath} (${(out.content.length / 1024).toFixed(1)} KB)`);
  }
}

main().catch((error) => {
  console.error('[pop-grass] Error:', error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
