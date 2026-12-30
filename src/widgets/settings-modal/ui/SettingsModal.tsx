import { useCallback, useEffect, useState } from 'react';
import { Box, Dialog } from '@mui/material';
import { IconX } from '@tabler/icons-react';
import { useLocation } from 'react-router-dom';

import { OperatorUpdatePanel } from '@/widgets/profile/system-update-panel';

import {
  DeploymentEditor,
  History,
  OperationBanner,
  ReviewDialog,
  RuntimeEditor,
  useDeployment,
  useRuntimeDrafts,
} from '@/entities/config/app-settings';

import type { UserReadSchema } from '@/shared/gatewayClient';
import {
  type SettingsSectionId,
  useSettingsModal,
} from '@/shared/lib/settings-modal';
import { FONT_FAMILY, tokens } from '@/shared/ui/clean-minimal/tokens';
import {
  playSpotlight,
  SettingButton,
  SettingDialog,
  SettingIconButton,
  settingRowId,
} from '@/shared/ui/settings-layout';

import {
  deploymentSearchItems,
  sectionLabel,
  settingsSections,
} from '../model/sections';
import { useUnsavedGuard } from '../model/useUnsavedGuard';

import { SavedStatus } from './SavedStatus';
import { SettingsMenu } from './SettingsMenu';

/** Highlights and focuses the setting that a link or the search points to. */
function focusSetting(field: string) {
  const row = document.getElementById(settingRowId(field));
  if (!row) return;
  const control =
    row.querySelector<HTMLElement>(
      'input:enabled:not([aria-hidden]),[role="combobox"],[role="switch"]:enabled,[role="radio"][aria-checked="true"]'
    ) ?? row;
  control.focus({ preventScroll: true });
  row.scrollIntoView?.({ block: 'center' });
  playSpotlight(row);
}

export function SettingsModal({ user }: { user: UserReadSchema }) {
  const d = useDeployment();
  const runtime = useRuntimeDrafts();
  const { target, open: go, close } = useSettingsModal();
  const { key: visit } = useLocation();
  const section = target?.section ?? 'general';
  const field = target?.field;

  const isDirty = (id: SettingsSectionId) =>
    id === 'network' || id === 'workers'
      ? !!d.drafts[id]
      : runtime.dirty(id).length > 0;
  const dirty = settingsSections.filter(({ id }) => isDirty(id));
  const dirtyLabels = dirty.map(({ label }) => `«${label}»`).join(', ');

  const [isLeaving, setIsLeaving] = useState(false);
  const isAnyDirty = dirty.length > 0;
  const requestClose = useCallback(() => {
    if (isAnyDirty) setIsLeaving(true);
    else close();
  }, [close, isAnyDirty]);
  useUnsavedGuard(isAnyDirty && !isLeaving, requestClose);

  // Rows appear once the values are loaded, so the search waits for them.
  const loaded =
    section === 'network' || section === 'workers'
      ? !!d.live
      : !runtime.loading;
  useEffect(() => {
    if (field && loaded) focusSetting(field);
  }, [field, loaded, visit]);

  const guard = runtime.values['runtime.oom_guard'];
  const memory = d.drafts.workers?.memory_mib ?? d.live?.workers.memory_mib;
  const oomWarning =
    typeof guard === 'object' &&
    guard.mode === 'WORKER_THRESHOLD' &&
    guard.worker_threshold_type === 'ABSOLUTE_MB' &&
    !!memory &&
    Number(guard.worker_threshold_mb) >= Number(memory);

  // The latest result wins, whichever of the two stores it came from.
  const [notice, setNotice] = useState<{ id: number; message: string }>();
  const announce = (message: string) =>
    setNotice(previous => ({ id: (previous?.id ?? 0) + 1, message }));
  useEffect(() => {
    if (runtime.saved) announce('Сохранено');
  }, [runtime.saved]);
  const operationId = d.operation?.id;
  const stage = d.operation?.stage;
  useEffect(() => {
    if (!operationId) return;
    if (stage === 'succeeded') announce('Применено');
    if (stage === 'cancelled') announce('Ожидание отменено');
  }, [operationId, stage]);

  const renderSection = () => {
    switch (section) {
      case 'network':
      case 'workers':
        return (
          <DeploymentEditor
            key={section}
            deployment={d}
            group={section}
            go={go}
            oomWarning={oomWarning}
          />
        );
      case 'maintenance':
        return <OperatorUpdatePanel currentUser={user} />;
      case 'history':
        return <History deployment={d} runtime={runtime} go={go} />;
      default:
        return (
          <RuntimeEditor
            key={section}
            model={runtime}
            section={section}
            oomWarning={oomWarning}
          />
        );
    }
  };

  return (
    <Dialog
      open
      maxWidth={false}
      onClose={requestClose}
      aria-labelledby='settings-title'
      // Shortcuts of the page below must not fire from the window.
      onKeyDown={event => event.stopPropagation()}
      slotProps={{
        backdrop: { sx: { backgroundColor: tokens.backdrop } },
        paper: {
          sx: {
            width: 1000,
            maxWidth: 'calc(100% - 32px)',
            height: 700,
            maxHeight: 'calc(100% - 32px)',
            m: 2,
            overflow: 'hidden',
            borderRadius: '12px',
            boxShadow: tokens.dialogShadow,
            backgroundColor: tokens.surface,
            fontFamily: FONT_FAMILY,
            fontSize: 13,
            lineHeight: '20px',
            color: tokens.text,
          },
        },
      }}
    >
      <Box
        component='header'
        sx={{
          height: 48,
          flex: 'none',
          display: 'flex',
          alignItems: 'center',
          p: '0 10px 0 16px',
          borderBottom: `1px solid ${tokens.border}`,
        }}
      >
        <Box
          component='h1'
          id='settings-title'
          sx={{ m: 0, mr: 'auto', fontSize: 14, fontWeight: 600 }}
        >
          Настройки
        </Box>
        {notice && <SavedStatus key={notice.id} message={notice.message} />}
        <SettingIconButton
          aria-label='Закрыть настройки'
          onClick={requestClose}
        >
          <IconX size={18} />
        </SettingIconButton>
      </Box>
      <Box
        sx={{
          flex: 1,
          minHeight: 0,
          display: 'flex',
          '@media (max-width: 720px)': { flexDirection: 'column' },
        }}
      >
        <SettingsMenu
          current={section}
          items={[
            ...runtime.fields.map(item => ({
              section: item.section,
              field: item.key,
              label: item.label,
              terms: [item.description, item.key, item.keywords].join(' '),
            })),
            ...deploymentSearchItems,
          ]}
          isDirty={isDirty}
          isOffline={id =>
            (id === 'network' || id === 'workers') && !!d.readError
          }
          go={go}
        />
        <Box
          component='section'
          aria-label={sectionLabel(section)}
          sx={{
            flex: 1,
            minWidth: 0,
            minHeight: 0,
            display: 'flex',
            flexDirection: 'column',
          }}
        >
          <OperationBanner deployment={d} />
          {renderSection()}
        </Box>
      </Box>
      <ReviewDialog deployment={d} />
      {isLeaving && (
        <SettingDialog
          title='Закрыть без сохранения?'
          onClose={() => setIsLeaving(false)}
          actions={
            <>
              <SettingButton onClick={() => setIsLeaving(false)}>
                Продолжить
              </SettingButton>
              <SettingButton primary onClick={close}>
                Закрыть
              </SettingButton>
            </>
          }
        >
          Пропадут изменения: {dirtyLabels}.
        </SettingDialog>
      )}
    </Dialog>
  );
}
