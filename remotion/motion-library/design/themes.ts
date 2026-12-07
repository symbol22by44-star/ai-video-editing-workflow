export const themes = {
  editorial: {surface:'#111d2a', field:'#1b2b3c', line:'#39516b', text:'#f3f6f8', muted:'#aebfd0', accent:'#91c9ff', accentInk:'#101d2b'},
  maige: {surface:'#FFFFFF', field:'#EEF2FF', line:'#CCD6FF', text:'#17213A', muted:'#52607B', accent:'#0129E1', accentInk:'#FFFFFF'},
  ivory: {surface:'#f6f2e9', field:'#e9e1d2', line:'#b0a693', text:'#1f292c', muted:'#505d5e', accent:'#8c5d2b', accentInk:'#ffffff'},
} as const;
export type ThemeName = keyof typeof themes;
export const themeNames = ['editorial','maige','ivory'] as const satisfies readonly ThemeName[];

export function getTheme(name: ThemeName, accent?: string) {
  return {...themes[name], accent:accent ?? themes[name].accent};
}
export type Theme = ReturnType<typeof getTheme>;
