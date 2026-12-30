import * as React from 'react';
import { Dialog, styled } from '@mui/material';

import { FONT_FAMILY, tokens } from '@/shared/ui/clean-minimal/tokens';

const Title = styled('h2')({
  margin: 0,
  padding: '20px 24px 0',
  fontSize: 15,
  lineHeight: '22px',
  fontWeight: 600,
});

const Content = styled('div')({
  display: 'flex',
  flexDirection: 'column',
  minHeight: 0,
  overflowY: 'auto',
  padding: '14px 24px 20px',
  fontSize: 13,
  lineHeight: '20px',
  color: tokens.textSecondary,
});

const Actions = styled('div')({
  display: 'flex',
  justifyContent: 'flex-end',
  gap: 8,
  padding: '0 24px 20px',
});

/** Small dialog over the settings window. */
export const SettingDialog = ({
  title,
  width = 400,
  onClose,
  actions,
  children,
}: {
  title: string;
  width?: number;
  onClose: () => void;
  actions: React.ReactNode;
  children: React.ReactNode;
}) => {
  const titleId = React.useId();
  return (
    <Dialog
      open
      maxWidth={false}
      onClose={onClose}
      aria-labelledby={titleId}
      // Shortcuts of the page below must not fire from the dialog.
      onKeyDown={event => event.stopPropagation()}
      slotProps={{
        backdrop: { sx: { backgroundColor: tokens.backdrop } },
        paper: {
          sx: {
            width,
            m: 2,
            borderRadius: '12px',
            boxShadow: tokens.dialogShadow,
            fontFamily: FONT_FAMILY,
            color: tokens.text,
          },
        },
      }}
    >
      <Title id={titleId}>{title}</Title>
      <Content>{children}</Content>
      <Actions>{actions}</Actions>
    </Dialog>
  );
};

const FieldLabel = styled('div')({
  paddingBottom: 4,
  fontSize: 12.5,
  lineHeight: '18px',
  color: tokens.textSecondary,
});

/** A caption above a control, for dialogs and grouped fields. */
export const CaptionedField = ({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) => (
  <div>
    <FieldLabel aria-hidden>{label}</FieldLabel>
    {children}
  </div>
);
