import {z} from 'zod';
import {placementDefaults as defaults} from './tokens';
import {themeNames} from './themes';

export const text = (max:number) => z.string().trim().min(1).max(max);
export const normalized = z.number().min(0).max(1);
export const commonSchema = z.strictObject({
  theme:z.enum(themeNames).default(defaults.theme),
  accent:z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Expected a six-digit hex color').optional(),
  x:normalized.default(defaults.x),
  y:normalized.default(defaults.y),
  maxWidth:z.number().min(0.25).max(1).default(defaults.maxWidth),
  scale:z.number().min(0.5).max(1.35).default(defaults.scale),
  anchor:z.enum(['top-left','top','top-right','left','center','right','bottom-left','bottom','bottom-right']).default(defaults.anchor),
  alignment:z.enum(['left','center','right']).default(defaults.alignment),
  speed:z.number().min(0.6).max(2.5).default(defaults.speed),
  staticLayout:z.boolean().default(defaults.staticLayout),
});
export type CommonProps = z.output<typeof commonSchema>;

export const relativeMedia = z.string().min(1).max(240).refine(
  (path)=>!/[\\:%?#]/.test(path) && path.split('/').every((part)=>part && part!=='.' && part!=='..'),
  'Use a relative path under the Remotion public directory',
);
