import { Box, Typography } from '@mui/material';

import type { MasterFormPreviewSchema } from '@/shared/gatewayClient';
import { Button, Card, CardContent } from '@/shared/ui/primitives';

import type { MasterFormDecisionState } from '../../lib/importRequest';

interface ImportMasterFormsSummaryProps {
  forms: MasterFormPreviewSchema[];
  decisions: Record<string, MasterFormDecisionState>;
  disabled: boolean;
  onConfigure: () => void;
}

export const ImportMasterFormsSummary = ({
  forms,
  decisions,
  disabled,
  onConfigure,
}: ImportMasterFormsSummaryProps) => {
  const bound = forms.filter(
    form => decisions[form.ref]?.action === 'bind'
  ).length;

  return (
    <Card>
      <CardContent
        sx={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 1,
          px: 1.5,
          py: 1,
        }}
      >
        <Box>
          <Typography variant='subtitle2' component='h3'>
            Мастер-формы
          </Typography>
          <Typography variant='caption' color='text.secondary'>
            {bound} привязано · {forms.length - bound} пропущено
          </Typography>
        </Box>
        <Button
          type='button'
          size='sm'
          variant='link'
          disabled={disabled}
          onClick={onConfigure}
        >
          Настроить мастер-формы
        </Button>
      </CardContent>
    </Card>
  );
};
