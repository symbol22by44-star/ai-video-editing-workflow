import {z} from 'zod';

export const schema=z.strictObject({
  title:z.string().trim().min(1).max(12),
  subtitle:z.string().trim().min(1).max(44),
  rows:z.array(z.strictObject({label:z.string().trim().min(1).max(8),value:z.number().nonnegative().max(10000)})).min(3).max(4),
  unit:z.string().trim().min(1).max(4),
  source:z.string().trim().min(1).max(35),
  ratio:z.enum(['16:9','3:4','9:16']).optional(),
  seconds:z.number().min(4).max(12),
}).refine(value=>value.rows.some(row=>row.value>0),{path:['rows'],message:'至少一个数值大于零'});
export type Content=z.infer<typeof schema>;
