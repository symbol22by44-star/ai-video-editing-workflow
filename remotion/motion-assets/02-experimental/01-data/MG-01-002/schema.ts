import {z} from 'zod';

export const schema=z.strictObject({
  title:z.string().trim().min(1).max(9).regex(/^[^\r\n]+$/u),
  subtitle:z.string().trim().min(1).max(21).regex(/^[^\r\n]+$/u),
  rows:z.array(z.strictObject({label:z.string().trim().min(1).max(5),value:z.number().min(0).max(9999).refine(n=>n===0||n>=.1)})).length(3).refine(rows=>rows.some(row=>row.value>0),'至少有一个正值'),
  unit:z.string().trim().min(1).max(4),
  source:z.string().trim().min(1).max(28),
  ratio:z.enum(['9:16','3:4']).optional(),
  seconds:z.number().min(3.6).max(12),
});
