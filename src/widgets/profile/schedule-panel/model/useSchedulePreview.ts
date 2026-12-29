import { useEffect, useState } from 'react';

import {
  client,
  type SchedulePreviewRequest,
  type SchedulePreviewResponse,
} from '@/shared/gatewayClient';

type Forecast = {
  key: string;
  recheck: string | number;
  preview?: SchedulePreviewResponse;
  failed?: boolean;
};

/** A token for an older draft must never enable Save, even for one render. */
export function useSchedulePreview(
  request: SchedulePreviewRequest | null,
  recheck: string | number = 0
) {
  const key = request ? JSON.stringify(request) : '';
  const [result, setResult] = useState<Forecast>();
  useEffect(() => {
    setResult(undefined);
    if (!key) return;
    const abort = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const { data } = await client.projects.scheduler.v2.preview.post(
          { body: JSON.parse(key) },
          { silent: true, signal: abort.signal }
        );
        if (!abort.signal.aborted) setResult({ key, recheck, preview: data });
      } catch {
        if (!abort.signal.aborted) setResult({ key, recheck, failed: true });
      }
    }, 300);
    return () => {
      abort.abort();
      window.clearTimeout(timer);
    };
  }, [key, recheck]);
  return result?.key === key && result.recheck === recheck ? result : undefined;
}
