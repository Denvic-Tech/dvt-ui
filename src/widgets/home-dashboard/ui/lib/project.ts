import type { ProjectReadSchema } from '@/shared/gatewayClient';
import { instantMs } from '@/shared/lib/time';

export const getProjectTimestamp = (project: ProjectReadSchema): number => {
  const rawValue = project.updated_at ?? project.created_at;
  const timestamp = rawValue ? instantMs(rawValue) : Number.NaN;

  return Number.isFinite(timestamp) ? timestamp : 0;
};
