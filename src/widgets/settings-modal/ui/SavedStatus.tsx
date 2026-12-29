import { useEffect, useState } from 'react';
import { Box } from '@mui/material';
import { IconCheck } from '@tabler/icons-react';

import { tokens } from '@/shared/ui/clean-minimal/tokens';

const VISIBLE_MS = 4000;

/** Result of the last action. Disappears by itself. */
export function SavedStatus({ message }: { message: string }) {
  const [visible, setVisible] = useState(true);
  useEffect(() => {
    const timer = window.setTimeout(() => setVisible(false), VISIBLE_MS);
    return () => window.clearTimeout(timer);
  }, []);
  if (!visible) return null;
  return (
    <Box
      role='status'
      sx={{
        display: 'flex',
        alignItems: 'center',
        gap: '5px',
        mr: '8px',
        fontSize: 12.5,
        color: tokens.textSecondary,
      }}
    >
      <IconCheck size={15} stroke={2.2} color={tokens.accent} />
      {message}
    </Box>
  );
}
