import {z} from 'zod';

export const schema=z.strictObject({
  title:z.string().trim().min(1).max(9).regex(/^[^\r\n]+$/u),
  subtitle:z.string().trim().min(1).max(21).regex(/^[^\r\n]+$/u),
  media:z.string().regex(/^[\w-]+\/(?:[\w-]+\/)*[\w-]+\.(?:mp4|webm|jpg|jpeg|png|webp)$/i,'使用 Remotion public 目录中的相对媒体路径'),
  mediaSeconds:z.number().min(.1).max(600),
  source:z.string().trim().min(1).max(28),
  ratio:z.enum(['9:16','3:4']).optional(),
  seconds:z.number().min(4.5).max(12),
});
