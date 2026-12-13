import {z} from 'zod';

export const schema=z.strictObject({
  title:z.string().trim().min(1).max(12),
  subtitle:z.string().trim().min(1).max(36),
  layers:z.array(z.strictObject({label:z.string().trim().min(1).max(8),detail:z.string().trim().min(1).max(15)})).length(3),
  ratio:z.enum(['16:9','3:4','9:16']).optional(),
  seconds:z.number().min(4).max(12),
});
export type Content=z.infer<typeof schema>;
