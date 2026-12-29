import { useEffect, useState } from 'react';
import { CircularProgress, styled } from '@mui/material';

import type { AppSettingHistoryItemSchema } from '@/shared/gatewayClient';
import type { SettingsSectionId } from '@/shared/lib/settings-modal';
import { tokens } from '@/shared/ui/clean-minimal/tokens';
import {
  SettingButton,
  SettingDescription,
  SettingGroup,
  SettingLabel,
  SettingNote,
  SettingsBody,
} from '@/shared/ui/settings-layout';

import { appSettingsApi } from '../api/appSettingsApi';
import { normalizeFieldValue } from '../model/adapters';
import {
  describeChanges,
  groupLabel,
  stages,
  toDraft,
} from '../model/deployment';
import type { Deployment } from '../model/hooks/useDeployment';
import type { RuntimeDrafts } from '../model/hooks/useRuntimeDrafts';
import { runtimeHistoryValue } from '../model/runtime';

interface Props {
  deployment: Deployment;
  runtime: RuntimeDrafts;
  go: (section: SettingsSectionId, field?: string) => void;
}

interface Entry {
  id: string;
  time: Date;
  actor: string;
  label: string;
  /** Empty when the old value must stay hidden. */
  from?: string;
  to: string;
  /** Why the change did not stay in force. */
  note?: string | undefined;
  action?: { label: string; hint: string; disabled: boolean; run: () => void };
}

const Row = styled('div')({
  display: 'grid',
  gridTemplateColumns: 'minmax(200px, 1fr) auto 88px',
  columnGap: 16,
  alignItems: 'center',
  padding: '12px 0',
  borderTop: `1px solid ${tokens.divider}`,
  '&:first-of-type': { borderTop: 0 },
  '@media (max-width: 720px)': {
    gridTemplateColumns: 'minmax(0, 1fr) 88px',
    rowGap: 6,
    '& > :nth-of-type(2)': {
      gridRow: 2,
      gridColumn: '1 / -1',
      justifyContent: 'start',
    },
  },
});
const Values = styled('div')({
  maxWidth: 360,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'flex-end',
  gap: 8,
  fontSize: 13,
  lineHeight: '20px',
  whiteSpace: 'pre-line',
  overflowWrap: 'anywhere',
  fontVariantNumeric: 'tabular-nums',
  '& > span': { minWidth: 0 },
});

function dayLabel(date: Date) {
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);
  if (date.toDateString() === today.toDateString()) return 'Сегодня';
  if (date.toDateString() === yesterday.toDateString()) return 'Вчера';
  return date.toLocaleDateString('ru-RU', {
    day: 'numeric',
    month: 'long',
    ...(date.getFullYear() !== today.getFullYear() && { year: 'numeric' }),
  });
}

const RESTORE = {
  label: 'Вернуть',
  hint: 'Подставить прежнее значение. Его нужно будет сохранить',
};

export function History({ deployment: d, runtime, go }: Props) {
  const [rows, setRows] = useState<AppSettingHistoryItemSchema[]>();
  const [error, setError] = useState(false);
  useEffect(() => {
    let disposed = false;
    appSettingsApi
      .allHistory()
      .then(items => {
        if (!disposed) setRows(items);
      })
      .catch(() => {
        if (!disposed) setError(true);
      });
    return () => {
      disposed = true;
    };
  }, []);

  const operations = (d.state?.history ?? []).map((op): Entry => {
    const { group } = op;
    const changes = describeChanges(
      group,
      op.before,
      op.after,
      d.state?.interfaces ?? []
    );
    const single = changes.length === 1;
    const text = (side: 'from' | 'to') =>
      changes
        .map(row => (single ? '' : row.label + ': ') + row[side])
        .join('\n');
    const applied = op.stage === 'succeeded';
    return {
      id: op.id,
      time: new Date(op.created_at),
      actor: op.actor,
      label: single ? changes[0].label : groupLabel[group],
      from: text('from'),
      to: text('to'),
      ...(applied
        ? {
            action: {
              ...RESTORE,
              disabled:
                !!d.drafts[group] || !!d.state?.active || d.pending || !d.live,
              run: () => {
                d.edit(group, toDraft(op.before)[group]);
                go(group);
              },
            },
          }
        : {
            note: [stages[op.stage], op.detail].filter(Boolean).join('. '),
          }),
    };
  });
  const values = (rows ?? []).flatMap((row, index): Entry[] => {
    const field = runtime.fields.find(item => item.key === row.key);
    // Unknown or removed definitions might have been secret.
    if (!field) return [];
    const secret = field.secret || field.kind === 'password';
    return [
      {
        id: row.key + index,
        time: new Date(row.changed_at),
        actor: row.changed_by ?? '',
        label: field.label,
        to: secret
          ? 'Пароль изменён'
          : runtimeHistoryValue(field, row.new_value),
        ...(!secret && { from: runtimeHistoryValue(field, row.old_value) }),
        ...(field.runtimeEditable && {
          action: {
            ...(secret
              ? { label: 'Заменить', hint: 'Ввести пароль заново' }
              : RESTORE),
            disabled:
              field.key in runtime.draft ||
              runtime.saving ||
              runtime.loading ||
              !!runtime.error,
            run: () => {
              if (!secret)
                runtime.edit(field, normalizeFieldValue(row.old_value, field));
              go(field.section, field.key);
            },
          },
        }),
      },
    ];
  });
  const days = new Map<string, Entry[]>();
  [...operations, ...values]
    .sort((a, b) => b.time.getTime() - a.time.getTime())
    .forEach(entry => {
      const day = dayLabel(entry.time);
      days.set(day, [...(days.get(day) ?? []), entry]);
    });
  const loading = (!rows && !error) || runtime.loading;

  return (
    <SettingsBody>
      {(error || runtime.error) && (
        <SettingNote>
          Не удалось загрузить историю настроек приложения.
        </SettingNote>
      )}
      {d.readError && !d.state && (
        <SettingNote>
          Менеджер установки не подключён. История сети и воркеров недоступна.
        </SettingNote>
      )}
      {loading ? (
        <CircularProgress size={20} sx={{ mt: '14px' }} />
      ) : (
        !days.size &&
        !error && <SettingNote tone='info'>Изменений пока нет.</SettingNote>
      )}
      {!loading &&
        Array.from(days, ([day, entries]) => (
          <SettingGroup key={day} title={day}>
            {entries.map(
              ({ id, time, actor, label, from, to, note, action }) => (
                <Row key={id}>
                  <div style={{ minWidth: 0 }}>
                    <SettingLabel>{label}</SettingLabel>
                    <SettingDescription>
                      {time.toLocaleTimeString('ru-RU', {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                      , {actor || 'Система'}
                    </SettingDescription>
                    {note && (
                      <SettingDescription style={{ color: tokens.warningText }}>
                        {note}
                      </SettingDescription>
                    )}
                  </div>
                  <Values>
                    {from !== undefined && (
                      <>
                        <span style={{ color: tokens.textMuted }}>{from}</span>
                        <span aria-hidden style={{ color: tokens.iconMuted }}>
                          →
                        </span>
                      </>
                    )}
                    <span>{to}</span>
                  </Values>
                  <div>
                    {action && (
                      <SettingButton
                        title={action.hint}
                        aria-label={action.label + ' · ' + label}
                        disabled={action.disabled}
                        sx={{ width: '100%', height: 32, p: 0 }}
                        onClick={action.run}
                      >
                        {action.label}
                      </SettingButton>
                    )}
                  </div>
                </Row>
              )
            )}
          </SettingGroup>
        ))}
    </SettingsBody>
  );
}
