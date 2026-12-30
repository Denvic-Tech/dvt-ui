import * as React from 'react';

import { useBuildVersion } from '@/features/profile/build-version-info';
import {
  getSystemUpdateOwnerKey,
  useSystemUpdate,
} from '@/features/profile/system-update';

import type { UserReadSchema } from '@/shared/gatewayClient';
import { useConfirmDialog } from '@/shared/ui/confirm-dialog';
import {
  SettingButton,
  SettingGroup,
  SettingNote,
  SettingRow,
  SettingsBanner,
  SettingsBody,
  SettingTextField,
} from '@/shared/ui/settings-layout';

interface SystemUpdatePanelProps {
  currentUser: UserReadSchema | null;
}

// The backend resolves this tag to the latest stable release.
const LATEST_TAG = 'latest';

export const SystemUpdatePanel = ({ currentUser }: SystemUpdatePanelProps) => {
  const { confirm } = useConfirmDialog();
  const {
    versionInfo,
    isLoading: versionLoading,
    loadBuildVersion,
  } = useBuildVersion();
  const { phase, marker, error, start, resume, clear, clearStartError } =
    useSystemUpdate();
  const [tag, setTag] = React.useState(LATEST_TAG);
  const [validationError, setValidationError] = React.useState<string | null>(
    null
  );
  const ownerKey = getSystemUpdateOwnerKey(currentUser);
  const ownsMarker = Boolean(
    marker && ownerKey && marker.ownerKey === ownerKey
  );
  const pausedMarker = ownsMarker && marker?.paused ? marker : null;
  const isStarting = phase === 'starting';
  const targetVersion = tag.trim();
  const isFormDisabled = isStarting || Boolean(marker);
  const canStart = Boolean(targetVersion) && !isFormDisabled;

  React.useEffect(() => {
    void loadBuildVersion();
  }, [loadBuildVersion]);

  const handleStart = async () => {
    if (!targetVersion) {
      setValidationError('Укажите версию');
      return;
    }

    if (!ownerKey) {
      setValidationError('Не удалось определить текущего пользователя.');
      return;
    }

    const approved = await confirm({
      title: 'Запустить обновление DVT?',
      message: `Будет запущено обновление до версии «${targetVersion}». Gateway, UI и другие сервисы временно станут недоступны. Не закрывайте приложение до появления результата.`,
      confirmLabel: 'Запустить обновление',
      cancelLabel: 'Отмена',
      confirmColor: 'error',
      maxWidth: 'sm',
    });

    if (!approved) {
      return;
    }

    try {
      await start({ ownerKey, version: targetVersion });
    } catch {
      // The slice exposes the locally rendered API error.
    }
  };

  const handleResetPausedMarker = async () => {
    const approved = await confirm({
      title: 'Сбросить локальный статус?',
      message:
        'DVT перестанет отслеживать это обновление в текущей вкладке. Само обновление в installation manager остановлено не будет.',
      confirmLabel: 'Сбросить статус',
      cancelLabel: 'Отмена',
      confirmColor: 'error',
      maxWidth: 'sm',
    });

    if (approved) {
      clear();
    }
  };

  const currentVersion =
    versionLoading && !versionInfo
      ? 'Определяем…'
      : (versionInfo?.version ?? 'Неизвестна');

  return (
    <>
      {pausedMarker ? (
        <SettingsBanner
          title='Проверка обновления приостановлена'
          actions={
            <>
              <SettingButton onClick={() => void handleResetPausedMarker()}>
                Сбросить статус
              </SettingButton>
              <SettingButton primary onClick={resume}>
                Продолжить проверку
              </SettingButton>
            </>
          }
        >
          DVT долго не отвечал при переходе на {pausedMarker.targetVersion}.
          Обновление могло продолжиться в менеджере установки.
        </SettingsBanner>
      ) : null}
      <SettingsBody aria-busy={isStarting}>
        <SettingGroup>
          <SettingRow label='Текущая версия'>{currentVersion}</SettingRow>
          <SettingRow
            label='Обновить до версии'
            description='latest — последний стабильный релиз'
          >
            <div style={{ display: 'flex', gap: 8 }}>
              <div style={{ width: 220 }}>
                <SettingTextField
                  label='Версия или тег образов'
                  value={tag}
                  disabled={isFormDisabled}
                  spellCheck={false}
                  error={validationError ?? undefined}
                  onChange={value => {
                    setTag(value);
                    setValidationError(null);
                    clearStartError();
                  }}
                  onKeyDown={event => {
                    if (event.key === 'Enter' && canStart) {
                      event.preventDefault();
                      void handleStart();
                    }
                  }}
                />
              </div>
              <SettingButton
                primary
                sx={{ height: 36 }}
                disabled={!canStart}
                onClick={() => void handleStart()}
              >
                {isStarting ? 'Запускаем…' : 'Обновить'}
              </SettingButton>
            </div>
          </SettingRow>
          {phase === 'idle' && error ? (
            <SettingNote tone='error'>
              Не удалось запустить обновление. {error.message}
            </SettingNote>
          ) : null}
        </SettingGroup>
      </SettingsBody>
    </>
  );
};
