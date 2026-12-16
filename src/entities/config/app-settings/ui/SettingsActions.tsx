import { Box, Stack, Typography } from '@mui/material';
import { IconArrowBackUp } from '@tabler/icons-react';
import type { ReactNode } from 'react';

import { Button } from '@/shared/ui/primitives';

export const Undo = ({
  previous,
  onUndo,
  label,
}: {
  previous: string;
  onUndo: () => void;
  label: string;
}) => (
  <Stack direction='row' gap={1} alignItems='center' flexWrap='wrap'>
    <Typography fontSize={12} color='primary'>
      Изменено · Было {previous}
    </Typography>
    <Button
      size='xs'
      variant='ghost'
      aria-label={'Отменить изменение · ' + label}
      startIcon={<IconArrowBackUp size={15} />}
      onClick={onUndo}
    >
      Отменить
    </Button>
  </Stack>
);

export function SettingsActions({
  children,
  dirty,
  onDiscard,
  onSubmit,
  disabled,
  pending,
  action,
}: {
  children: ReactNode;
  dirty: boolean;
  onDiscard: () => void;
  onSubmit: () => void;
  disabled: boolean;
  pending: boolean;
  action: string;
}) {
  return (
    <Box
      sx={{
        display: 'flex',
        gap: 1,
        alignItems: 'center',
        flexWrap: 'wrap',
        position: 'sticky',
        bottom: 0,
        zIndex: 2,
        py: 2,
        borderTop: 1,
        borderColor: 'divider',
        backgroundColor: 'background.paper',
      }}
    >
      <Typography
        role='status'
        sx={{
          mr: 'auto',
          fontSize: 13,
          color: dirty ? 'primary.main' : 'text.secondary',
        }}
      >
        {dirty ? 'Есть изменения · ' : ''}
        {children}
      </Typography>
      <Button
        size='sm'
        variant='ghost'
        disabled={!dirty || pending}
        onClick={onDiscard}
      >
        Сбросить
      </Button>
      <Button
        size='sm'
        disabled={!dirty || pending || disabled}
        sx={{
          '&.Mui-disabled': {
            background: 'none',
            backgroundColor: 'action.disabledBackground',
            color: 'text.secondary',
            boxShadow: 'none',
            opacity: 1,
          },
        }}
        onClick={onSubmit}
      >
        {pending ? 'Подождите…' : action}
      </Button>
    </Box>
  );
}
