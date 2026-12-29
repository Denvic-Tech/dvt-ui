import { useEffect, useMemo, useState } from 'react';

import { useCurrentUser } from '@/entities/user/model/useCurrentUser';

import { toApiErrorPayload } from '@/shared/lib/errors';

import { appSettingsApi } from '../../api/appSettingsApi';
import {
  buildAppSettingsPageUpdatePayload,
  createAppSettingsFormValues,
  validateAppSettingsFormValues,
} from '../adapters';
import {
  type RuntimeField,
  runtimeField,
  type RuntimeSection,
} from '../runtime';
import type { AppSettingsFormValues, AppSettingsRecord } from '../types';

import { useAppSettings } from './useAppSettings';

export function useRuntimeDrafts() {
  const { reload } = useCurrentUser(false);
  const {
    definitions,
    definitionsStatus,
    settings,
    loadAll,
    resetState,
    error,
    definitionsError,
    status,
  } = useAppSettings();
  const [draft, setDraft] = useState<AppSettingsFormValues>({});
  const [confirmed, setConfirmed] = useState<AppSettingsRecord>();
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState('');
  const [saveError, setSaveError] = useState<{
    section: RuntimeSection;
    message: string;
  }>();
  useEffect(() => {
    void loadAll().catch(() => {
      /* The store exposes both read errors. */
    });
    return resetState;
  }, [loadAll, resetState]);
  const fields = useMemo(() => definitions.map(runtimeField), [definitions]);
  const initial = useMemo(
    () =>
      createAppSettingsFormValues({ fields, settings: confirmed ?? settings }),
    [fields, confirmed, settings]
  );
  const values = { ...initial, ...draft };
  const dirty = (section: string) =>
    fields.filter(field => field.section === section && field.key in draft);
  const errors = validateAppSettingsFormValues({
    fields: fields.filter(field => field.key in draft),
    values,
  });
  const pending = Object.keys(draft).length > 0;
  function edit(
    field: RuntimeField,
    value: AppSettingsFormValues[string],
    clearSecret = false
  ) {
    if (saving || !field.runtimeEditable) return;
    setSaved('');
    setSaveError(undefined);
    setDraft(previous => {
      const next = { ...previous };
      const current = initial[field.key];
      const same =
        field.secret || field.kind === 'password'
          ? !clearSecret && !value
          : JSON.stringify(value) === JSON.stringify(current) ||
            (field.kind === 'number' && String(value) === String(current));
      if (value === undefined || same) delete next[field.key];
      else next[field.key] = value;
      return next;
    });
  }
  function discard(section: RuntimeSection) {
    const keys = dirty(section);
    setDraft(previous => {
      const next = { ...previous };
      keys.forEach(field => delete next[field.key]);
      return next;
    });
    setSaveError(undefined);
  }
  async function save(section: RuntimeSection) {
    const changes = dirty(section);
    if (saving || !changes.length || changes.some(field => errors[field.key]))
      return;
    setSaving(true);
    setSaveError(undefined);
    try {
      // Secret drafts must never enter Redux action metadata or persisted state.
      const updated = await appSettingsApi.upsert(
        buildAppSettingsPageUpdatePayload({ fields: changes, values })
      );
      setConfirmed(updated as AppSettingsRecord);
      if (
        changes.some(
          ({ key }) =>
            key === 'runtime.time_zone' ||
            key === 'runtime.zoned_schedules_enabled'
        )
      ) {
        await reload({ silent: true });
      }
      discard(section);
      setSaved(section);
    } catch (e) {
      const payload = toApiErrorPayload(e, 'Не удалось сохранить настройки.');
      setSaveError({
        section,
        message: changes.some(f => f.secret)
          ? 'Не удалось сохранить данные подключения. Проверьте поля и повторите попытку.'
          : (payload.description ?? payload.message),
      });
    } finally {
      setSaving(false);
    }
  }
  return {
    fields,
    values,
    draft,
    initial,
    dirty,
    pending,
    errors,
    saved,
    saving,
    saveError,
    edit,
    discard,
    save,
    loading: [definitionsStatus, status].some(
      s => s === 'idle' || s === 'loading'
    ),
    error: error ?? definitionsError,
  };
}
export type RuntimeDrafts = ReturnType<typeof useRuntimeDrafts>;
