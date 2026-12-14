import { type FormEvent, useState } from 'react';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';

import { useUpdateMasterFormVersionTagMutation } from '@/entities/master-form';

import type { MasterFormVersionReadSchema } from '@/shared/gatewayClient';
import { Button, Chip, Input } from '@/shared/ui/primitives';

import { describeVersionError } from '../model/versionErrors';

export function VersionTagEditor({
  version,
  readOnly,
}: {
  readOnly: boolean;
  version: MasterFormVersionReadSchema;
}) {
  const [updateTag, { isLoading }] = useUpdateMasterFormVersionTagMutation();
  const [draft, setDraft] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<{
    previousTag: string | null;
    tag: string | null;
  } | null>(null);

  if (saved && saved.previousTag !== version.version_tag) {
    setSaved(null);
  }
  const currentTag =
    saved && saved.previousTag === version.version_tag
      ? saved.tag
      : version.version_tag;
  const nextTag = draft?.trim() || null;

  async function saveTag(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (readOnly || isLoading || draft === null || nextTag === currentTag)
      return;
    setError(null);
    try {
      const updated = await updateTag({
        formId: version.form_id,
        versionNumber: version.version_number,
        versionTag: nextTag,
      }).unwrap();
      setSaved({ previousTag: version.version_tag, tag: updated.version_tag });
      setDraft(null);
    } catch (error) {
      const conflict =
        typeof error === 'object' &&
        error !== null &&
        'status' in error &&
        error.status === 409;
      setError(
        conflict
          ? 'Этот тег уже используется в другой версии.'
          : describeVersionError(error, 'Не удалось обновить тег версии.')
      );
    }
  }

  if (readOnly) {
    return currentTag ? (
      <Typography variant='body2'>Тег · {currentTag}</Typography>
    ) : null;
  }

  if (draft === null) {
    return (
      <Stack
        direction='row'
        useFlexGap
        flexWrap='wrap'
        spacing={1}
        alignItems='center'
      >
        {currentTag && (
          <Chip sx={{ maxWidth: '100%' }} title={currentTag}>
            {currentTag}
          </Chip>
        )}
        <Button
          type='button'
          size='sm'
          variant='ghost'
          onClick={() => setDraft(currentTag ?? '')}
        >
          {currentTag ? 'Изменить тег' : 'Добавить тег'}
        </Button>
      </Stack>
    );
  }

  return (
    <Stack component='form' spacing={1} onSubmit={saveTag}>
      <Input
        autoFocus
        label='Тег версии'
        placeholder='Зима-2026'
        value={draft}
        disabled={isLoading}
        error={Boolean(error)}
        helperText={
          currentTag && !error
            ? 'Оставьте поле пустым, чтобы удалить тег.'
            : undefined
        }
        onChange={event => {
          setDraft(event.target.value);
          setError(null);
        }}
      />
      {error && (
        <Typography role='alert' variant='body2' color='error.main'>
          {error}
        </Typography>
      )}
      <Stack direction='row' spacing={1}>
        <Button
          type='submit'
          size='sm'
          disabled={isLoading || nextTag === currentTag}
        >
          {isLoading ? 'Сохранение…' : 'Сохранить тег'}
        </Button>
        <Button
          type='button'
          size='sm'
          variant='ghost'
          disabled={isLoading}
          onClick={() => {
            setError(null);
            setDraft(null);
          }}
        >
          Отмена
        </Button>
      </Stack>
    </Stack>
  );
}
