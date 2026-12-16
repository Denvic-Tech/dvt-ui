import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { v4 as uuid } from 'uuid';

import type {
  DeploymentState,
  SettingsChange,
  SettingsOperation,
  SettingsPreview,
} from '@/shared/gatewayClient';
import { toApiErrorPayload } from '@/shared/lib/errors';

import { deploymentApi, type OperationAction } from '../../api/deploymentApi';
import {
  type Drafts,
  type Group,
  parseNetwork,
  parseWorkers,
  toDraft,
} from '../deployment';

type PendingReview = {
  group: Group;
  change: SettingsChange;
  preview: SettingsPreview;
  key: string;
};
const failure = (e: unknown) => {
  const error = toApiErrorPayload(e, 'Нет связи с менеджером установки.');
  return (
    [error.detail, error.description, error.message].find(
      value => typeof value === 'string' && value.trim()
    ) ?? 'Не удалось проверить конфигурацию.'
  );
};
const equal = (a: unknown, b: unknown) =>
  JSON.stringify(a) === JSON.stringify(b);

// Only a group's original values matter for conflict detection. A successful
// worker operation may advance the revision while a network draft is open.
export function useDeployment() {
  const [state, setState] = useState<DeploymentState>();
  const [readError, setReadError] = useState('');
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  const [drafts, setDrafts] = useState<Partial<Drafts>>({});
  const [base, setBase] = useState<Partial<Drafts>>({});
  const [review, setReview] = useState<PendingReview>();
  const [last, setLast] = useState<SettingsOperation>();
  const [uncertain, setUncertain] = useState(false);
  const lock = useRef(false);
  const sequence = useRef(0);
  const live = useMemo(() => state && toDraft(state.config), [state]);
  const operation = state?.active ?? last;

  const refresh = useCallback(async () => {
    const request = ++sequence.current;
    try {
      const next = await deploymentApi.read();
      if (request !== sequence.current) return;
      setState(next);
      setReadError('');
      setLast(
        previous =>
          next.active ??
          next.history?.find(op => op.id === previous?.id) ??
          previous
      );
    } catch (e) {
      if (request === sequence.current) setReadError(failure(e));
    }
  }, []);
  useEffect(() => {
    void refresh();
  }, [refresh]);
  const polling = !!state?.active || uncertain;
  useEffect(() => {
    if (!polling || pending) return;
    let stopped = false;
    let timer: number;
    const poll = async () => {
      await refresh();
      if (!stopped) timer = window.setTimeout(poll, 2500);
    };
    timer = window.setTimeout(poll, 2000);
    return () => {
      stopped = true;
      window.clearTimeout(timer);
    };
  }, [polling, pending, refresh]);

  function edit<K extends Group>(group: K, next: Drafts[K] | undefined) {
    const original = base[group] ?? live?.[group];
    const value = equal(original, next) ? undefined : next;
    setDrafts(prev => ({ ...prev, [group]: value }));
    setBase(prev => ({ ...prev, [group]: value ? original : undefined }));
    setError('');
  }
  const stale = (group: Group) =>
    !!base[group] && !equal(base[group], live?.[group]);
  async function run(task: () => Promise<void>) {
    if (lock.current) return;
    lock.current = true;
    setPending(true);
    setError('');
    sequence.current++;
    try {
      await task();
    } catch (e) {
      setError(failure(e));
      await refresh();
    } finally {
      lock.current = false;
      setPending(false);
    }
  }
  function prepare(group: Group, reconcile: boolean) {
    if (!state || !live || stale(group) || state.active || review) return;
    const change: SettingsChange = {
      revision: state.revision,
      reconcile,
      ...(group === 'workers'
        ? { workers: parseWorkers(drafts.workers ?? live.workers) }
        : { network: parseNetwork(drafts.network ?? live.network) }),
    };
    return run(async () => {
      const preview = await deploymentApi.preview(change);
      setReview({ group, change, preview, key: uuid() });
    });
  }

  const accepted = useCallback((op: SettingsOperation) => {
    setLast(op);
    setReview(undefined);
    setUncertain(false);
    setError('');
    setDrafts(prev => ({ ...prev, [op.group]: undefined }));
    setBase(prev => ({ ...prev, [op.group]: undefined }));
  }, []);
  useEffect(() => {
    if (!uncertain || !review || !state) return;
    const op =
      state.active ??
      state.history?.find(
        item =>
          !equal(item.before, item.after) &&
          item.stage === 'succeeded' &&
          equal(item.after, state.config)
      );
    if (
      op &&
      op.group === review.group &&
      equal(op.after, review.preview.after) &&
      equal(op.before, review.preview.before)
    )
      accepted(op);
  }, [accepted, review, state, uncertain]);

  function apply() {
    if (!review) return;
    return run(async () => {
      try {
        const op = await deploymentApi.apply(review.change, review.key);
        accepted(op);
        setState(previous => previous && { ...previous, active: op });
      } catch (e) {
        const status = toApiErrorPayload(e, '').status;
        setUncertain(!status || status >= 500);
        throw e;
      }
      await refresh();
    });
  }
  function act(action: OperationAction) {
    if (!operation) return;
    return run(async () => {
      const result = await deploymentApi.action(operation.id, action);
      setLast(result);
      setState(prev => prev && { ...prev, active: result });
      await refresh();
    });
  }
  function closeReview() {
    if (pending) return;
    setReview(undefined);
    setUncertain(false);
    setError('');
  }
  return {
    state,
    live,
    base,
    drafts,
    edit,
    stale,
    prepare,
    apply,
    act,
    review,
    closeReview,
    refresh,
    pending,
    error,
    operation,
    readError,
    uncertain,
  };
}
export type Deployment = ReturnType<typeof useDeployment>;
