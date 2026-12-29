import { useId, useState } from 'react';
import { Box, Stack, Typography } from '@mui/material';
import { Link } from 'react-router-dom';
import { z } from 'zod';

import { useDeleteMasterFormMutation } from '@/entities/master-form';

import {
  type MasterFormReadSchema,
  zDependentProjectUsageSchema,
} from '@/shared/gatewayClient';
import type { ApiErrorPayload } from '@/shared/lib/errors';
import {
  Alert,
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/shared/ui/primitives';

const usageSchema = zDependentProjectUsageSchema
  .pick({
    project_id: true,
    project_name: true,
    node_ui_id: true,
    node_display_name: true,
  })
  .partial({ node_ui_id: true });
const conflictSchema = z.object({ usages: z.array(usageSchema) });

export function DeleteMasterFormDialog({
  form,
  showProjects,
  onClose,
}: {
  form: MasterFormReadSchema;
  showProjects: boolean;
  onClose: () => void;
}) {
  const id = useId();
  const [deleteForm, { isLoading: isDeleting }] = useDeleteMasterFormMutation();
  const [usages, setUsages] = useState<z.infer<typeof usageSchema>[] | null>(
    null
  );
  const [error, setError] = useState<string | null>(null);

  const handleDelete = async () => {
    if (isDeleting) return;

    setError(null);
    try {
      await deleteForm(form.id).unwrap();
      onClose();
    } catch (error) {
      const payload = error as ApiErrorPayload;
      if (
        payload?.status === 409 &&
        (payload.name === 'MASTER_FORM_IN_USE' ||
          payload.code === 'MASTER_FORM_IN_USE' ||
          payload.code === 'MASTER_FORMS_011')
      ) {
        const conflict = showProjects
          ? conflictSchema.safeParse(payload.meta?.['raw'])
          : null;
        setUsages(conflict?.success ? conflict.data.usages : []);
      } else {
        setError(payload?.message || 'Не удалось удалить мастер-форму.');
      }
    }
  };

  return (
    <Dialog
      open
      aria-labelledby={`${id}-title`}
      aria-describedby={`${id}-description`}
      onClose={() => {
        if (!isDeleting) onClose();
      }}
    >
      <DialogHeader>
        <DialogTitle id={`${id}-title`}>
          {usages
            ? showProjects
              ? 'Мастер-форма используется в проектах'
              : 'Мастер-форма используется'
            : 'Удалить мастер-форму?'}
        </DialogTitle>
        <DialogDescription id={`${id}-description`}>
          {usages
            ? showProjects
              ? `Мастер-форму «${form.name}» нельзя удалить, пока она используется в пайплайнах.`
              : `Мастер-форму «${form.name}» нельзя удалить, пока она используется.`
            : `Мастер-форма «${form.name}», её версии и строки будут удалены.`}
        </DialogDescription>
      </DialogHeader>
      {showProjects && !!usages?.length && (
        <DialogContent sx={{ maxHeight: '50dvh', overflowY: 'auto' }}>
          <Stack component='ul' spacing={1} sx={{ my: 0, pl: 2.5 }}>
            {usages.map((usage, index) => (
              <Typography
                component='li'
                key={`${usage.project_id}:${usage.node_ui_id ?? index}`}
                variant='body2'
              >
                <Box
                  component={Link}
                  to={`/project-editor/${encodeURIComponent(usage.project_id)}`}
                  sx={{ color: 'primary.main' }}
                >
                  {usage.project_name}
                </Box>
                {' — '}
                {usage.node_display_name}
              </Typography>
            ))}
          </Stack>
        </DialogContent>
      )}
      {error && (
        <DialogContent>
          <Alert variant='destructive'>{error}</Alert>
        </DialogContent>
      )}
      <DialogFooter>
        <Button
          variant='outline'
          onClick={onClose}
          disabled={isDeleting}
          autoFocus
        >
          {usages ? 'Закрыть' : 'Отмена'}
        </Button>
        {!usages && (
          <Button
            variant='destructive'
            onClick={() => void handleDelete()}
            disabled={isDeleting}
          >
            {isDeleting ? 'Удаление…' : 'Удалить'}
          </Button>
        )}
      </DialogFooter>
    </Dialog>
  );
}
