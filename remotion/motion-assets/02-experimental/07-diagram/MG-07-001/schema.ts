import {z} from 'zod';

export const schema=z.strictObject({
  title:z.string().trim().min(1).max(9).regex(/^[^\r\n]+$/u),
  subtitle:z.string().trim().min(1).max(21).regex(/^[^\r\n]+$/u),
  inputs:z.array(z.string().trim().min(1).max(5)).length(3),
  result:z.string().trim().min(1).max(8),
  ratio:z.enum(['9:16','3:4']).optional(),
  seconds:z.number().min(3.6).max(12),
});
