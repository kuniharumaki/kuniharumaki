import type { ContributionLevel } from './fetch.js';

export type PaletteName = 'pop-green' | 'candy' | 'sunset';
export type ThemeMode = 'light' | 'dark';

export interface LevelStyle {
  fill: string;
  hachure: string;
  stroke: string;
}

export interface ThemePalette {
  cardBg: string;
  cardShadow: string;
  dotColor: string;
  ink: string;
  mutedInk: string;
  accent: string;
  badgeFills: [string, string, string];
  donutColors: string[];
  levels: Record<ContributionLevel, LevelStyle>;
}

export const PALETTES: Record<PaletteName, Record<ThemeMode, ThemePalette>> = {
  'pop-green': {
    light: {
      cardBg: '#FFFDF7',
      cardShadow: '#E7DEC8',
      dotColor: '#E5DDD0',
      ink: '#2B2930',
      mutedInk: '#6D6875',
      accent: '#7BE37E',
      badgeFills: ['#E3F9D7', '#FFF0B8', '#DFF4FF'],
      donutColors: ['#f34b7d', '#4C8EDA', '#3CC96E', '#FFD24C', '#9E85FF', '#9EA6B2'],
      levels: {
        0: { fill: '#F4EFE4', hachure: '#EAE3D4', stroke: '#D7CEBE' },
        1: { fill: '#D4F9B8', hachure: '#B5EE8C', stroke: '#5AA84F' },
        2: { fill: '#8AE88C', hachure: '#60D668', stroke: '#2E8F47' },
        3: { fill: '#3CC96E', hachure: '#22AD54', stroke: '#1B6E3A' },
        4: { fill: '#188C4C', hachure: '#0F6E39', stroke: '#104929' },
      },
    },
    dark: {
      cardBg: '#1D1F28',
      cardShadow: '#111218',
      dotColor: '#2E3140',
      ink: '#F2ECE1',
      mutedInk: '#A39EB0',
      accent: '#4CD476',
      badgeFills: ['#243A2E', '#3A3422', '#233544'],
      donutColors: ['#FF6B95', '#6AAEFF', '#52E082', '#FFE066', '#B59EFF', '#A39EB0'],
      levels: {
        0: { fill: '#262936', hachure: '#2D3140', stroke: '#3C4054' },
        1: { fill: '#295938', hachure: '#357348', stroke: '#59B06E' },
        2: { fill: '#328E52', hachure: '#42AB65', stroke: '#7CE689' },
        3: { fill: '#4AD477', hachure: '#6BE693', stroke: '#B0FBC4' },
        4: { fill: '#87FA9B', hachure: '#B4FFBF', stroke: '#E0FFE6' },
      },
    },
  },
  candy: {
    light: {
      cardBg: '#FFFDF9',
      cardShadow: '#F2DCE8',
      dotColor: '#EBE0E5',
      ink: '#2E2836',
      mutedInk: '#746B80',
      accent: '#FF9EBB',
      badgeFills: ['#FFF2B2', '#FFD9E6', '#D4F5FF'],
      donutColors: ['#FF7EA7', '#FFD645', '#42D0EB', '#AE8AFF', '#6EE7B7', '#A59CB0'],
      levels: {
        0: { fill: '#F6F0EC', hachure: '#ECE3DC', stroke: '#DCD1C9' },
        1: { fill: '#FFE87A', hachure: '#FFD645', stroke: '#C99316' },
        2: { fill: '#FFA6C2', hachure: '#FF7EA7', stroke: '#CC4370' },
        3: { fill: '#74E3F7', hachure: '#42D0EB', stroke: '#198CA6' },
        4: { fill: '#AE8AFF', hachure: '#8F61FF', stroke: '#5A36B8' },
      },
    },
    dark: {
      cardBg: '#1E1C29',
      cardShadow: '#12101A',
      dotColor: '#312E42',
      ink: '#F6EFFA',
      mutedInk: '#A9A0B8',
      accent: '#FF85B3',
      badgeFills: ['#3A3420', '#3D2434', '#203642'],
      donutColors: ['#FF8EB7', '#F5D669', '#6BDBF5', '#BC9EFF', '#7CE6B8', '#A9A0B8'],
      levels: {
        0: { fill: '#282638', hachure: '#302D42', stroke: '#413E59' },
        1: { fill: '#E6C245', hachure: '#F5D669', stroke: '#FFF0A6' },
        2: { fill: '#F06A9B', hachure: '#FF8EB7', stroke: '#FFC4DA' },
        3: { fill: '#3BC9E8', hachure: '#6BDBF5', stroke: '#B3F2FF' },
        4: { fill: '#9E78FF', hachure: '#BC9EFF', stroke: '#DFD1FF' },
      },
    },
  },
  sunset: {
    light: {
      cardBg: '#FFFBF5',
      cardShadow: '#F0DEC9',
      dotColor: '#EAE0D3',
      ink: '#302725',
      mutedInk: '#786864',
      accent: '#FFB36B',
      badgeFills: ['#FFF0BA', '#FFE0C4', '#FFD6DF'],
      donutColors: ['#FF786E', '#FFB570', '#FFE48C', '#CC4B7D', '#6BAED6', '#A89B96'],
      levels: {
        0: { fill: '#F6EFE6', hachure: '#EDE3D5', stroke: '#DCD0C1' },
        1: { fill: '#FFE48C', hachure: '#FFD257', stroke: '#CC921D' },
        2: { fill: '#FFB570', hachure: '#FF9640', stroke: '#CC621B' },
        3: { fill: '#FF786E', hachure: '#F55349', stroke: '#BF322E' },
        4: { fill: '#CC4B7D', hachure: '#AD3162', stroke: '#781E43' },
      },
    },
    dark: {
      cardBg: '#201C24',
      cardShadow: '#131017',
      dotColor: '#342E3B',
      ink: '#F7EFEA',
      mutedInk: '#AD9EA8',
      accent: '#FF9852',
      badgeFills: ['#3B3320', '#3E2B20', '#3D2230'],
      donutColors: ['#FF7E78', '#FFA361', '#F2CC68', '#F071A8', '#7CC2EB', '#AD9EA8'],
      levels: {
        0: { fill: '#2A2530', hachure: '#322C3A', stroke: '#443D4F' },
        1: { fill: '#E0B648', hachure: '#F2CC68', stroke: '#FFE9A8' },
        2: { fill: '#F0883E', hachure: '#FFA361', stroke: '#FFCAA3' },
        3: { fill: '#F25D55', hachure: '#FF7E78', stroke: '#FFB5B0' },
        4: { fill: '#D94E8A', hachure: '#F071A8', stroke: '#FFADD1' },
      },
    },
  },
};
