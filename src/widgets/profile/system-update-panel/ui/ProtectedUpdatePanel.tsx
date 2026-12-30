import { useCallback, useEffect, useRef, useState } from 'react';
import { FormControlLabel } from '@mui/material';
import { IconExternalLink } from '@tabler/icons-react';

import {
  clearSystemUpdateMarker,
  OPERATOR_UPDATE_SESSION_KEY,
} from '@/entities/system-availability';

import {
  type CatalogView,
  client,
  type OperationView,
  type OperatorAction,
  type UpdateRequest,
  zOperationView,
} from '@/shared/gatewayClient';
import { toApiErrorPayload } from '@/shared/lib/errors';
import { displayTime } from '@/shared/lib/time';
import { Checkbox } from '@/shared/ui/primitives';
import {
  SettingButton,
  SettingDialog,
  SettingGroup,
  SettingLinkButton,
  SettingNote,
  SettingRow,
  SettingsBanner,
  SettingsBody,
  SettingSelect,
} from '@/shared/ui/settings-layout';

import { OperationDetails } from './OperationDetails';
import { updateFailureMessage } from './updateFailureMessage';

const submissionKey = 'dvt-protected-update-submission';
const reloadedKey = 'dvt-protected-update-reloaded';
const terminal = new Set(['succeeded', 'cancelled', 'failed']);
const updateFailure = (exception: unknown) =>
  toApiErrorPayload(
    exception,
    'Не удалось получить состояние операции обновления.'
  );

const actionLabels: Record<OperatorAction, string> = {
  apply: 'Применить обновление',
  resume: 'Продолжить операцию',
  cancel_preparation: 'Отменить подготовку',
  extend_maintenance: 'Продлить ожидание задач',
  defer_maintenance: 'Отложить обслуживание',
  recover_manager: 'Восстановить доступ к мастеру',
  return_to_source: 'Вернуть прежний комплект',
  restore_start: 'Запустить восстановленный DVT',
};

function conflictId(detail: unknown): string | undefined {
  if (
    detail &&
    typeof detail === 'object' &&
    'operation_id' in detail &&
    typeof detail.operation_id === 'string'
  )
    return detail.operation_id;
  return undefined;
}

export function ProtectedUpdatePanel({
  managerOrigin,
}: {
  managerOrigin: string;
}) {
  const [operation, setOperation] = useState<OperationView | null>(null);
  const selectedId = useRef(
    sessionStorage.getItem(OPERATOR_UPDATE_SESSION_KEY)
  );
  const lastStage = useRef(operation?.stage);
  const [operations, setOperations] = useState<OperationView[]>([]);
  const [activeOperation, setActiveOperation] = useState<OperationView | null>(
    null
  );
  const [channel, setChannel] = useState<'stable' | 'rc'>('stable');
  const [catalog, setCatalog] = useState<CatalogView | null>(null);
  const [version, setVersion] = useState('');
  const [rcConfirmed, setRcConfirmed] = useState(false);
  const [confirmation, setConfirmation] = useState<OperatorAction | null>(null);
  const [pending, setPending] = useState(false);
  const [disconnected, setDisconnected] = useState(false);
  const [error, setError] = useState('');
  const [catalogError, setCatalogError] = useState('');
  const [catalogRevision, setCatalogRevision] = useState(0);
  const [journalLoaded, setJournalLoaded] = useState(false);
  const busy =
    activeOperation !== null ||
    (operation !== null && !terminal.has(operation.stage));
  const manager = new URL(managerOrigin);
  if (operation)
    manager.hash = new URLSearchParams({ operation: operation.id }).toString();

  const show = useCallback((result: OperationView) => {
    selectedId.current = result.id;
    sessionStorage.setItem(OPERATOR_UPDATE_SESSION_KEY, result.id);
    lastStage.current = result.stage;
    setOperation(result);
  }, []);

  useEffect(() => {
    let stopped = false;
    let timer: number | undefined;

    async function poll() {
      try {
        const activeResponse = await client.update.operations.active.get(
          undefined,
          { silent: true }
        );
        // The generated Axios client converts a successful JSON null to an empty object.
        const activeResult = zOperationView.safeParse(activeResponse.data);
        const active = activeResult.success ? activeResult.data : null;
        const history = (
          await client.update.operations.get(undefined, { silent: true })
        ).data;
        const pinned = selectedId.current;
        let result =
          history.find(row => row.id === pinned) ?? active ?? history[0];
        if (pinned && result?.id !== pinned) {
          try {
            result = (
              await client.update.operations
                .operationId(pinned)
                .get(undefined, {
                  silent: true,
                })
            ).data;
          } catch (exception) {
            if (updateFailure(exception).status !== 404) throw exception;
          }
        }
        if (stopped) return;
        if (result) {
          const completed =
            pinned === result.id &&
            lastStage.current &&
            !terminal.has(lastStage.current) &&
            result.stage === 'succeeded';
          show(result);
          if (completed && sessionStorage.getItem(reloadedKey) !== result.id) {
            sessionStorage.setItem(reloadedKey, result.id);
            clearSystemUpdateMarker();
            window.location.reload();
            return;
          }
        }
        setOperations(history);
        setActiveOperation(active);
        setJournalLoaded(true);
        setDisconnected(false);
      } catch (exception) {
        if (stopped) return;
        const status = updateFailure(exception).status;
        if (status === 401 || status === 403) return;
        setDisconnected(true);
      }
      if (!stopped) timer = window.setTimeout(() => void poll(), 2200);
    }

    void poll();
    return () => {
      stopped = true;
      window.clearTimeout(timer);
    };
  }, [show]);

  useEffect(() => {
    if (busy) return;
    let stopped = false;
    setCatalog(null);
    setCatalogError('');
    client.update.releases
      .get({ query: { channel } }, { silent: true })
      .then(({ data }) => {
        if (stopped) return;
        setCatalog(data);
        setVersion(
          data.recommended_stable?.version ?? data.releases[0]?.version ?? ''
        );
      })
      .catch(exception => {
        if (!stopped) setCatalogError(updateFailure(exception).message);
      });
    return () => {
      stopped = true;
    };
  }, [busy, channel, catalogRevision]);

  const path = catalog?.paths?.[version] ?? [];
  const target = catalog?.releases.find(release => release.version === version);

  async function run(action: () => Promise<void>) {
    setPending(true);
    setError('');
    try {
      await action();
    } catch (exception) {
      const failure = updateFailure(exception);
      const detail: unknown = failure.detail;
      const conflict = conflictId(detail);
      if (conflict) selectedId.current = conflict;
      const reason =
        detail &&
        typeof detail === 'object' &&
        'reason' in detail &&
        typeof detail.reason === 'string'
          ? detail.reason
          : null;
      const message = reason
        ? updateFailureMessage(reason)
        : (failure.description ?? failure.message);
      setError(
        conflict
          ? `Уже существует операция ${conflict}. Её состояние появится в журнале.`
          : message
      );
    } finally {
      setPending(false);
    }
  }

  function prepare() {
    if (!target || (channel === 'rc' && !rcConfirmed)) return;
    const body: UpdateRequest = {
      kind: 'update',
      version: target.version,
      manifest_digest: target.manifest_digest,
      confirm_rc:
        rcConfirmed &&
        (target.channel === 'rc' || /-?rc\d+$/.test(target.version)),
    };
    const intent = JSON.stringify(body);
    const saved = JSON.parse(sessionStorage.getItem(submissionKey) ?? 'null');
    const generatedKey = Array.from(
      crypto.getRandomValues(new Uint8Array(16)),
      value => value.toString(16).padStart(2, '0')
    ).join('');
    const key = saved?.intent === intent ? saved.key : generatedKey;
    sessionStorage.setItem(submissionKey, JSON.stringify({ intent, key }));
    void run(async () => {
      const headers = { 'Idempotency-Key': key, 'X-DVT-CSRF': '1' };
      const { data } = await client.update.operations.post(
        { body, headers },
        { silent: true }
      );
      show(data);
      sessionStorage.removeItem(submissionKey);
    });
  }

  function act(action: OperatorAction, confirm = false) {
    if (!operation || !operation.actions.includes(action)) return;
    void run(async () => {
      const { data } = await client.update.operations
        .operationId(operation.id)
        .actions.action(action)
        .post(
          { body: { confirm } },
          { headers: { 'X-DVT-CSRF': '1' }, silent: true }
        );
      show(data);
      setConfirmation(null);
    });
  }

  function downloadDiagnostics() {
    if (!operation) return;
    void run(async () => {
      const { data } = await client.update.operations
        .operationId(operation.id)
        .diagnostics.get(undefined, { silent: true });
      const url = URL.createObjectURL(
        new Blob([JSON.stringify(data, null, 2)], {
          type: 'application/json',
        })
      );
      const link = document.createElement('a');
      link.href = url;
      link.download = `dvt-${operation.id}.json`;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    });
  }

  const disabled = pending || disconnected;
  const requiresConfirm = (action: OperatorAction) =>
    action === 'apply' || action === 'return_to_source';

  const closeConfirmation = () => setConfirmation(null);
  const active =
    activeOperation && activeOperation.id !== operation?.id
      ? activeOperation
      : null;

  return (
    <>
      {disconnected && (
        <SettingsBanner title='Нет связи с DVT'>
          Показан последний известный этап. Проверяем состояние снова.
        </SettingsBanner>
      )}
      <SettingsBody>
        {error && <SettingNote tone='error'>{error}</SettingNote>}
        <SettingGroup>
          {catalog?.source && (
            <SettingRow
              label='Текущая версия'
              description={'Схема базы ' + catalog.source.revision}
            >
              {'DVT ' + catalog.source.version}
            </SettingRow>
          )}
          {!busy && journalLoaded && (
            <>
              <SettingRow
                label='Канал релизов'
                description={
                  channel === 'rc'
                    ? 'RC может работать нестабильно'
                    : 'Только проверенные версии'
                }
                width={220}
              >
                <SettingSelect
                  label='Канал релизов'
                  value={channel}
                  options={[
                    { value: 'stable', label: 'Стабильные' },
                    { value: 'rc', label: 'Предварительные (RC)' },
                  ]}
                  onChange={next => {
                    setChannel(next as 'stable' | 'rc');
                    setRcConfirmed(false);
                  }}
                />
              </SettingRow>
              {catalog && (
                <SettingRow
                  label='Обновить до версии'
                  description={
                    path.length > 1
                      ? 'Установятся по очереди ' + path.join(' → ')
                      : catalog.catalog_fetched_at
                        ? 'Каталог от ' +
                          displayTime(catalog.catalog_fetched_at, {
                            dateStyle: 'long',
                            timeStyle: 'short',
                          })
                        : undefined
                  }
                >
                  {catalog.releases.length > 0 ? (
                    <div style={{ display: 'flex', gap: 8 }}>
                      <div style={{ width: 220 }}>
                        <SettingSelect
                          label='Целевая версия'
                          value={version}
                          options={catalog.releases.map(row => ({
                            value: row.version,
                            label:
                              row.version +
                              (row.version ===
                              catalog.recommended_stable?.version
                                ? ' (рекомендуется)'
                                : ''),
                          }))}
                          onChange={next => {
                            setVersion(next);
                            setRcConfirmed(false);
                          }}
                        />
                      </div>
                      <SettingButton
                        primary
                        sx={{ height: 36 }}
                        onClick={prepare}
                        disabled={
                          disabled ||
                          !target ||
                          (channel === 'rc' && !rcConfirmed)
                        }
                      >
                        Подготовить
                      </SettingButton>
                    </div>
                  ) : (
                    'Обновлений нет'
                  )}
                </SettingRow>
              )}
              {channel === 'rc' && !!catalog?.releases.length && (
                <FormControlLabel
                  label='Подтверждаю выбор предварительного релиза'
                  slotProps={{
                    typography: { fontSize: 13, fontFamily: 'inherit' },
                  }}
                  control={
                    <Checkbox
                      checked={rcConfirmed}
                      onCheckedChange={setRcConfirmed}
                    />
                  }
                />
              )}
              {catalog?.catalog_error && (
                <SettingNote>
                  Каталог недоступен, показаны сохранённые данные (
                  {catalog.catalog_error}).
                </SettingNote>
              )}
              {catalog?.source_error && (
                <SettingNote>
                  Не удалось подтвердить текущую версию или схему базы.
                </SettingNote>
              )}
              {catalog && !catalog.trust_configured && (
                <SettingNote>Доверие к подписям не настроено.</SettingNote>
              )}
              {catalogError && (
                <SettingNote tone='error'>
                  {catalogError}{' '}
                  <button
                    type='button'
                    className='link'
                    onClick={() => setCatalogRevision(count => count + 1)}
                  >
                    Повторить
                  </button>
                </SettingNote>
              )}
            </>
          )}
          <SettingRow
            label='Мастер обновлений'
            description='Работает отдельно от DVT. Сохраните адрес до начала обслуживания'
          >
            <SettingLinkButton href={manager.href}>
              Открыть
              <IconExternalLink size={15} />
            </SettingLinkButton>
          </SettingRow>
          {active && (
            <SettingRow
              label={'Обновление до ' + active.version}
              description='Выполняется сейчас'
            >
              <SettingButton onClick={() => show(active)}>
                Показать
              </SettingButton>
            </SettingRow>
          )}
        </SettingGroup>
        {operation && (
          <OperationDetails operation={operation}>
            {operation.actions
              .filter(action => action !== 'restore_start')
              .map(action => (
                <SettingButton
                  key={action}
                  primary={action === 'apply'}
                  disabled={disabled}
                  onClick={() =>
                    requiresConfirm(action)
                      ? setConfirmation(action)
                      : act(action)
                  }
                >
                  {actionLabels[action]}
                </SettingButton>
              ))}
            <SettingButton disabled={disabled} onClick={downloadDiagnostics}>
              Скачать диагностику
            </SettingButton>
          </OperationDetails>
        )}
        {operations.length > 1 && (
          <SettingGroup title='Прошлые обновления'>
            <SettingRow label='Показать операцию' width={320}>
              <SettingSelect
                label='Операция'
                value={
                  operation && operations.some(row => row.id === operation.id)
                    ? operation.id
                    : ''
                }
                options={operations.map(entry => ({
                  value: entry.id,
                  label:
                    entry.version +
                    ' · ' +
                    displayTime(entry.created_at, {
                      dateStyle: 'medium',
                      timeStyle: 'short',
                    }),
                }))}
                onChange={id => {
                  const entry = operations.find(row => row.id === id);
                  if (entry) show(entry);
                }}
              />
            </SettingRow>
          </SettingGroup>
        )}
      </SettingsBody>
      {confirmation && (
        <SettingDialog
          title={
            confirmation === 'apply'
              ? 'Начать окно обслуживания?'
              : 'Подтвердить возврат?'
          }
          onClose={closeConfirmation}
          actions={
            <>
              <SettingButton onClick={closeConfirmation}>Назад</SettingButton>
              <SettingButton
                primary
                disabled={
                  disabled || !operation?.actions.includes(confirmation)
                }
                onClick={() => act(confirmation, true)}
              >
                {confirmation === 'apply'
                  ? 'Подтвердить применение'
                  : 'Подтвердить возврат'}
              </SettingButton>
            </>
          }
        >
          {confirmation === 'apply'
            ? 'DVT временно перестанет принимать новые запуски. Следить за обновлением можно в мастере обновлений.'
            : 'Записи, сделанные после создания резервной копии, пропадут. Изменения во внешних системах сохранятся.'}
        </SettingDialog>
      )}
    </>
  );
}
