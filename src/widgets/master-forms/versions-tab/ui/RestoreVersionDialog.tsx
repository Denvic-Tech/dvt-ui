import { type FormEvent, useId, useState } from 'react';
import FormControlLabel from '@mui/material/FormControlLabel';
import Stack from '@mui/material/Stack';

import {
  useRestoreMasterFormVersionMutation,
  type VersionRestoreMode,
} from '@/entities/master-form';

import type { MasterFormVersionReadSchema } from '@/shared/gatewayClient';
import {
  Alert,
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Input,
  RadioGroup,
  RadioGroupItem,
} from '@/shared/ui/primitives';

import { describeVersionError } from '../model/versionErrors';

const RESTORE_MODES: { value: VersionRestoreMode; label: string }[] = [
  {
    value: 'keep_current_rows',
    label:
      'Сохранить текущие строки активной версии (проверить совместимость со старой структурой)',
  },
  {
    value: 'restore_version_rows',
    label: 'Восстановить структуру вместе со снимком строк этой версии',
  },
];

interface RestoreVersionDialogProps {
  version: MasterFormVersionReadSchema;
  nextVersionNumber: number;
  hasMigration: boolean;
  onClose: () => void;
  onRestored: (version: number | 'migrating') => void;
}

export function RestoreVersionDialog({
  version,
  nextVersionNumber,
  hasMigration,
  onClose,
  onRestored,
}: RestoreVersionDialogProps) {
  const titleId = useId();
  const descriptionId = useId();
  const [mode, setMode] = useState<VersionRestoreMode>('keep_current_rows');
  const [tag, setTag] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [restoreVersion, { isLoading }] = useRestoreMasterFormVersionMutation();

  async function restore(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isLoading || hasMigration) return;
    setError(null);
    try {
      const outcome = await restoreVersion({
        formId: version.form_id,
        versionNumber: version.version_number,
        body: { mode, version_tag: tag.trim() || null },
      }).unwrap();
      onRestored(
        outcome.version.status === 'MIGRATING'
          ? 'migrating'
          : outcome.version.version_number
      );
    } catch (error) {
      setError(
        describeVersionError(error, 'Не удалось восстановить структуру версии.')
      );
    }
  }

  return (
    <Dialog
      open
      aria-labelledby={titleId}
      aria-describedby={descriptionId}
      onClose={() => {
        if (!isLoading) onClose();
      }}
    >
      <Stack component='form' onSubmit={restore}>
        <DialogHeader>
          <DialogTitle id={titleId}>
            Восстановить структуру как v{nextVersionNumber}
          </DialogTitle>
          <DialogDescription id={descriptionId}>
            Будет создана новая версия на основе v{version.version_number}.
            Выберите, какие строки использовать.
          </DialogDescription>
        </DialogHeader>
        <DialogContent>
          <RadioGroup
            value={mode}
            onValueChange={value => {
              const selected = RESTORE_MODES.find(
                option => option.value === value
              );
              if (selected) setMode(selected.value);
            }}
          >
            {RESTORE_MODES.map(option => (
              <FormControlLabel
                key={option.value}
                disabled={isLoading || hasMigration}
                control={<RadioGroupItem value={option.value} />}
                label={option.label}
              />
            ))}
          </RadioGroup>
          <Input
            label='Тег новой версии'
            placeholder='Зима-2026'
            value={tag}
            disabled={isLoading || hasMigration}
            onChange={event => {
              setTag(event.target.value);
              setError(null);
            }}
          />
          {hasMigration && (
            <Alert variant='warning'>
              Завершите миграцию строк перед восстановлением.
            </Alert>
          )}
          {error && <Alert variant='destructive'>{error}</Alert>}
        </DialogContent>
        <DialogFooter>
          <Button
            type='button'
            variant='outline'
            disabled={isLoading}
            onClick={onClose}
          >
            Отмена
          </Button>
          <Button type='submit' disabled={isLoading || hasMigration}>
            {isLoading ? 'Восстановление…' : 'Восстановить'}
          </Button>
        </DialogFooter>
      </Stack>
    </Dialog>
  );
}
