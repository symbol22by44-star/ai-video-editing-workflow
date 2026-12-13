import {z} from 'zod';

export const schema = z.strictObject({
  title: z.string().refine((value) => {
    const lines = value.split('\n');
    return lines.length === 2 && lines.every((line) => line.trim().length > 0 && [...line].length <= 8);
  }, '标题为两行，每行不超过八字'),
  ratio: z.literal('9:16').default('9:16'),
  seconds: z.number().min(3.6).max(8).default(3.667),
});
export type Props = z.output<typeof schema>;
