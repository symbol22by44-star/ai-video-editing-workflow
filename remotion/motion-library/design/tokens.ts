export const space = {xs: 8, sm: 14, md: 22, lg: 32, xl: 44} as const;
export const type = {
  family: '"Microsoft YaHei UI", "Microsoft YaHei", "Segoe UI", sans-serif',
  micro: 20,
  caption: 24,
  body: 31,
  heading: 50,
  display: 84,
} as const;
export const layout = {designWidth: 840, referenceHeight: 1440, radius: 24} as const;
export const placementDefaults = {
  theme: 'maige', x: 0.5, y: 0.48, maxWidth: 0.84,
  scale: 1, alignment: 'left', anchor: 'center', speed: 1, staticLayout: false,
} as const;
