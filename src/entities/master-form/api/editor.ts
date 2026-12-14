import { useEffect, useRef, useState } from 'react';
import { v4 as uuid } from 'uuid';

import { client, type MasterFormScratch } from '@/shared/gatewayClient';

type EditorState = 'checking' | 'editable' | 'locked' | 'error';

export function useMasterFormEditor(formId: string) {
  const [state, setState] = useState<EditorState>('checking');
  const [attempt, setAttempt] = useState(0);
  const [sessionId] = useState(() => uuid());
  const generation = useRef(0);
  useEffect(() => {
    const current = ++generation.current;
    const request = (release: boolean) =>
      client.masterForms
        .formId(formId)
        .editor.post(
          { body: { session_id: sessionId, release } },
          { silent: true, timeout: 12000 }
        );
    let timer: number;
    let stopped = false;
    let acquired = false;
    const release = () => {
      if (acquired)
        void request(true).catch(() => {
          /* The lease expires after a disconnect. */
        });
      acquired = false;
    };
    const renew = async () => {
      try {
        const { data } = await request(false);
        acquired = data;
        if (stopped) {
          if (current === generation.current) release();
          return;
        }
        setState(data ? 'editable' : 'locked');
      } catch {
        if (!stopped) setState('error');
      }
      if (!stopped) timer = window.setTimeout(renew, 20000);
    };
    const onPageHide = () => {
      window.clearTimeout(timer);
      release();
    };
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) setAttempt(n => n + 1);
    };
    void renew();
    window.addEventListener('pagehide', onPageHide);
    window.addEventListener('pageshow', onPageShow);
    return () => {
      stopped = true;
      window.clearTimeout(timer);
      window.removeEventListener('pagehide', onPageHide);
      window.removeEventListener('pageshow', onPageShow);
      release();
    };
  }, [formId, sessionId, attempt]);
  return {
    state,
    retry: () => {
      setState('checking');
      setAttempt(n => n + 1);
    },
  };
}

export const privateDraft = {
  async get(formId: string, signal: AbortSignal) {
    const { data } = await client.masterForms
      .formId(formId)
      .scratch.get(undefined, { silent: true, signal });
    // The generated Axios client replaces JSON null with an empty object.
    return data?.version_id ? data : null;
  },
  async save(formId: string, body: MasterFormScratch) {
    await client.masterForms
      .formId(formId)
      .scratch.put({ body }, { silent: true });
  },
  async discard(formId: string) {
    await client.masterForms
      .formId(formId)
      .scratch.delete(undefined, { silent: true });
  },
};
