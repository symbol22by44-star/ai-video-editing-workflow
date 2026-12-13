import {z} from 'zod';

export const schema=z.strictObject({
  title:z.string().trim().regex(/^[^\r\n]{1,4}\n[^\r\n]{1,4}$/u,'两行标题，每行 1–4 字'),
  subtitle:z.string().trim().min(1).max(21).regex(/^[^\r\n]+$/u),
  ratio:z.enum(['9:16','3:4']).optional(),
  seconds:z.number().min(3.6).max(12),
});
