import {z} from 'zod';
const line = (limit: number) => z.string().trim().min(1).max(limit).regex(/^[^\r\n]+$/u);
export const schema = z.object({
  title: line(10),
  documentTitle: line(12),
  rows: z.array(z.object({label: line(6),value: line(10)}).strict()).length(3),
  targetRow: z.number().int().min(1).max(3),
  callout: line(12),
  detail: line(22),
  theme: z.enum(['maige','editorial']),
  ratio: z.enum(['3:4','9:16','16:9']),
  seconds: z.number().min(4.4).max(9),
}).strict();
export type Props=z.infer<typeof schema>;
export const sizes = {'3:4':[1080,1440],'9:16':[1080,1920],'16:9':[1920,1080]} as const;
