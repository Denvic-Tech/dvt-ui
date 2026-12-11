import { type FormEvent, useId, useState } from 'react';
import { Box } from '@mui/material';

import { useUpdateMasterFormMetaMutation } from '@/entities/master-form';

import type { MasterFormReadSchema } from '@/shared/gatewayClient';
import type { ApiErrorPayload } from '@/shared/lib/errors';
import {
  Alert,
  Button,
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Input,
  Textarea,
} from '@/shared/ui/primitives';

export function EditMasterFormMetaDialog({
  form,
  onClose,
}: {
  form: MasterFormReadSchema;
  onClose: () => void;
}) {
  const titleId = useId();
  const [name, setName] = useState(form.name);
  const [description, setDescription] = useState(form.description ?? '');
  const [error, setError] = useState<string | null>(null);
  const [updateMeta, { isLoading: isSaving }] =
    useUpdateMasterFormMetaMutation();

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!name.trim() || isSaving) return;

    setError(null);
    try {
      await updateMeta({
        formId: form.id,
        body: { name: name.trim(), description: description.trim() || null },
      }).unwrap();
      onClose();
    } catch (error) {
      setError(
        (error as ApiErrorPayload)?.message ||
          'Не удалось обновить мастер-форму.'
      );
    }
  };

  return (
    <Dialog
      open
      aria-labelledby={titleId}
      onClose={() => {
        if (!isSaving) onClose();
      }}
    >
      <Box component='form' onSubmit={handleSubmit}>
        <DialogHeader>
          <DialogTitle id={titleId}>Изменить название и описание</DialogTitle>
        </DialogHeader>
        <DialogContent>
          <Input
            label='Название'
            autoFocus
            required
            value={name}
            onChange={event => setName(event.target.value)}
            disabled={isSaving}
          />
          <Textarea
            label='Описание'
            value={description}
            onChange={event => setDescription(event.target.value)}
            disabled={isSaving}
          />
          {error && <Alert variant='destructive'>{error}</Alert>}
        </DialogContent>
        <DialogFooter>
          <Button variant='outline' onClick={onClose} disabled={isSaving}>
            Отмена
          </Button>
          <Button type='submit' disabled={isSaving || !name.trim()}>
            {isSaving ? 'Сохранение…' : 'Сохранить'}
          </Button>
        </DialogFooter>
      </Box>
    </Dialog>
  );
}
