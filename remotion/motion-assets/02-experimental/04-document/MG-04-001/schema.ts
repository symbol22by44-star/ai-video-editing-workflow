import {z} from 'zod';

export const schema=z.strictObject({
  title:z.string().trim().min(1).max(12),
  subtitle:z.string().trim().min(1).max(40),
  document:z.string().trim().min(1).max(18),
  lines:z.array(z.string().trim().min(1).max(24)).length(3),
  focus:z.number().int().min(1).max(3),
  note:z.string().trim().min(1).max(28),
  source:z.string().trim().min(1).max(36),
  ratio:z.enum(['16:9','3:4','9:16']).optional(),
  seconds:z.number().min(4).max(12),
});
export type Content=z.infer<typeof schema>;
