import { useId, useState } from 'react';
import { Box, Typography } from '@mui/material';

import type { MasterFormPreviewSchema } from '@/shared/gatewayClient';
import {
  Alert,
  Badge,
  Button,
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Field,
  Select,
} from '@/shared/ui/primitives';

import {
  type MasterFormDecisionState,
  SKIP_MASTER_FORM,
} from '../../lib/importRequest';

interface MasterFormsMappingDialogProps {
  forms: MasterFormPreviewSchema[];
  decisions: Record<string, MasterFormDecisionState>;
  onApply: (decisions: Record<string, MasterFormDecisionState>) => void;
  onClose: () => void;
}

export const MasterFormsMappingDialog = ({
  forms,
  decisions,
  onApply,
  onClose,
}: MasterFormsMappingDialogProps) => {
  const titleId = useId();
  const [draft, setDraft] = useState(decisions);

  return (
    <Dialog open onClose={onClose} aria-labelledby={titleId}>
      <DialogHeader>
        <DialogTitle id={titleId}>Привязка мастер-форм</DialogTitle>
      </DialogHeader>
      <DialogContent sx={{ maxHeight: '65vh', overflowY: 'auto' }}>
        {forms.map(form => (
          <MasterFormMappingFields
            key={form.ref}
            form={form}
            decision={draft[form.ref] ?? SKIP_MASTER_FORM}
            onChange={decision =>
              setDraft(prev => ({ ...prev, [form.ref]: decision }))
            }
          />
        ))}
      </DialogContent>
      <DialogFooter>
        <Button type='button' variant='ghost' onClick={onClose}>
          Отмена
        </Button>
        <Button
          type='button'
          onClick={() => {
            onApply(draft);
            onClose();
          }}
        >
          Применить
        </Button>
      </DialogFooter>
    </Dialog>
  );
};

const MasterFormMappingFields = ({
  form,
  decision,
  onChange,
}: {
  form: MasterFormPreviewSchema;
  decision: MasterFormDecisionState;
  onChange: (decision: MasterFormDecisionState) => void;
}) => {
  const id = useId();
  const candidates = form.candidates ?? [];
  const candidate =
    decision.action === 'bind'
      ? candidates.find(item => item.id === decision.form_id)
      : undefined;
  const versions = candidate?.available_versions ?? [];
  const pinnedVersion = form.pinned_version_number;
  const pinnedTag = form.pinned_version_tag
    ? ` · ${form.pinned_version_tag}`
    : '';
  const versionFromBundle =
    pinnedVersion == null
      ? 'Без переопределения'
      : `Версия из файла (v${pinnedVersion}${pinnedTag})`;

  return (
    <Box
      component='section'
      aria-labelledby={`${id}-title`}
      sx={{ display: 'grid', minWidth: 0, gap: 1.25 }}
    >
      <Typography
        id={`${id}-title`}
        variant='subtitle2'
        component='h3'
        sx={{ overflowWrap: 'anywhere' }}
      >
        {form.name || form.ref}
      </Typography>
      {form.inaccessible && (
        <Typography variant='caption' color='text.secondary'>
          Схема исходной мастер-формы недоступна.
        </Typography>
      )}
      {!!form.expected_columns?.length && (
        <Typography
          variant='caption'
          color='text.secondary'
          sx={{ overflowWrap: 'anywhere' }}
        >
          Ожидаемые колонки —{' '}
          {form.expected_columns
            .map(column => `${column.name} (${column.kind})`)
            .join(', ')}
        </Typography>
      )}
      <Field
        label={<span id={`${id}-form`}>Целевая мастер-форма</span>}
        description={
          candidates.length === 0
            ? 'Нет доступных мастер-форм для привязки.'
            : undefined
        }
      >
        <Select
          labelId={`${id}-form`}
          value={candidate?.id ?? ''}
          placeholder='Пропустить'
          disabled={candidates.length === 0}
          options={[
            { value: '', label: 'Пропустить' },
            ...candidates.map(item => ({
              value: item.id,
              label: (
                <Box
                  sx={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 1,
                    minWidth: 0,
                  }}
                >
                  <Box
                    component='span'
                    sx={{
                      minWidth: 0,
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                    }}
                  >
                    {item.name}
                  </Box>
                  <Badge
                    variant={item.schema_compatible ? 'success' : 'warning'}
                  >
                    {item.schema_compatible ? 'Совместима' : 'Несовместима'}
                  </Badge>
                </Box>
              ),
            })),
          ]}
          onChange={formId =>
            onChange(
              formId
                ? { action: 'bind', form_id: formId, version_number: null }
                : SKIP_MASTER_FORM
            )
          }
        />
      </Field>
      {candidate && !candidate.schema_compatible && (
        <Alert variant='warning'>
          Схема целевой мастер-формы несовместима с версией из файла.
          {!!candidate.compatibility_issues?.length && (
            <Box
              component='ul'
              sx={{ m: 0, mt: 0.5, pl: 2.5, overflowWrap: 'anywhere' }}
            >
              {candidate.compatibility_issues.map(issue => (
                <li key={issue}>{issue}</li>
              ))}
            </Box>
          )}
        </Alert>
      )}
      {candidate && versions.length > 0 && (
        <Field label={<span id={`${id}-version`}>Целевая версия</span>}>
          <Select
            labelId={`${id}-version`}
            value={
              decision.version_number == null
                ? ''
                : String(decision.version_number)
            }
            placeholder={versionFromBundle}
            options={[
              { value: '', label: versionFromBundle },
              ...versions.map(version => ({
                value: String(version),
                label: `v${version}${version === candidate.active_version_number ? ' (активна)' : ''}`,
              })),
            ]}
            onChange={value =>
              onChange({
                ...decision,
                version_number: value ? Number(value) : null,
              })
            }
          />
        </Field>
      )}
    </Box>
  );
};
