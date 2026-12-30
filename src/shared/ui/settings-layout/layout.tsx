import * as React from 'react';
import { styled } from '@mui/material';
import { IconAlertTriangle } from '@tabler/icons-react';

import { scrollbarStyles, tokens } from '@/shared/ui/clean-minimal/tokens';

import { spotlight } from './spotlight';

/** Scrolling part of a settings section. */
export const SettingsBody = styled('div')({
  flex: 1,
  minHeight: 0,
  overflowY: 'auto',
  padding: '2px 16px 16px',
  ...scrollbarStyles(),
  scrollbarGutter: 'auto',
});

const FooterRoot = styled('footer')({
  minHeight: 56,
  flex: 'none',
  boxSizing: 'border-box',
  display: 'flex',
  alignItems: 'center',
  gap: 8,
  padding: '10px 16px',
  borderTop: `1px solid ${tokens.border}`,
});

const FooterText = styled('span')({
  flex: 1,
  minWidth: 0,
  fontSize: 12.5,
  lineHeight: '18px',
  color: tokens.textMuted,
  overflowWrap: 'anywhere',
});

export const SettingsFooter = ({
  hint,
  error,
  children,
}: {
  hint: string;
  error?: string | undefined;
  children: React.ReactNode;
}) => (
  <FooterRoot>
    <FooterText
      role={error ? 'alert' : 'status'}
      style={error ? { color: tokens.errorText } : undefined}
    >
      {error ?? hint}
    </FooterText>
    {children}
  </FooterRoot>
);

const GroupTitle = styled('h3')({
  margin: 0,
  padding: '28px 0 10px',
  borderBottom: `1px solid ${tokens.controlBorder}`,
  fontSize: 14,
  lineHeight: '20px',
  fontWeight: 600,
  color: tokens.text,
  'section:first-of-type > &': { paddingTop: 14 },
});

export const SettingDescription = styled('p')({
  margin: '2px 0 0',
  fontSize: 12.5,
  lineHeight: '18px',
  fontWeight: 400,
  color: tokens.textMuted,
  overflowWrap: 'anywhere',
});

export const SettingLabel = styled('div')({
  fontSize: 13,
  lineHeight: '20px',
  fontWeight: 500,
  color: tokens.text,
});

export const SettingGroup = ({
  title,
  description,
  children,
}: {
  title?: string | undefined;
  description?: string | undefined;
  children: React.ReactNode;
}) => (
  <section>
    {title ? (
      <GroupTitle>
        {title}
        {description ? (
          <SettingDescription as='span' style={{ display: 'block', margin: 0 }}>
            {description}
          </SettingDescription>
        ) : null}
      </GroupTitle>
    ) : null}
    {children}
  </section>
);

const RowRoot = styled('div')({
  ...spotlight(),
  display: 'grid',
  gridTemplateColumns: 'minmax(0, 1fr) auto',
  alignItems: 'center',
  columnGap: 56,
  padding: '14px 0',
  borderTop: `1px solid ${tokens.divider}`,
  '&:first-of-type': { borderTopColor: 'transparent' },
  '&:focus': { outline: 'none' },
  '@media (max-width: 720px)': {
    gridTemplateColumns: 'minmax(0, 1fr)',
    rowGap: 8,
  },
});

const RowControl = styled('div')({
  maxWidth: '100%',
  minWidth: 0,
  fontSize: 13,
  color: tokens.textSecondary,
  fontVariantNumeric: 'tabular-nums',
  overflowWrap: 'anywhere',
});

export const settingRowId = (field: string) => `setting-${field}`;

/** One setting: name and description on the left, control on the right. */
export const SettingRow = ({
  field,
  label,
  description,
  width,
  alignTop = false,
  children,
}: {
  /** Key that search and links use to find the row. */
  field?: string | undefined;
  label: string;
  description?: React.ReactNode;
  width?: number;
  alignTop?: boolean;
  children?: React.ReactNode;
}) => (
  <RowRoot
    {...(field ? { id: settingRowId(field), tabIndex: -1 } : {})}
    style={alignTop ? { alignItems: 'start' } : undefined}
  >
    <div style={{ minWidth: 0 }}>
      <SettingLabel>{label}</SettingLabel>
      {description ? (
        <SettingDescription>{description}</SettingDescription>
      ) : null}
    </div>
    <RowControl style={width ? { width } : undefined}>{children}</RowControl>
  </RowRoot>
);

const NoteRoot = styled('div')({
  display: 'flex',
  gap: 8,
  padding: '8px 0',
  fontSize: 12.5,
  lineHeight: '18px',
  color: tokens.warningText,
  overflowWrap: 'anywhere',
  '& > svg': { flex: 'none', marginTop: 1, color: tokens.warningIcon },
  '& > div': { minWidth: 0, flex: 1 },
  '& a, & button.link': {
    padding: 0,
    border: 0,
    background: 'none',
    font: 'inherit',
    fontWeight: 500,
    color: tokens.accentStrong,
    textDecoration: 'none',
    cursor: 'pointer',
  },
  '& a:hover, & button.link:hover': { color: tokens.accentHover },
});

export const SettingNote = ({
  tone = 'warning',
  children,
}: {
  tone?: 'warning' | 'error' | 'info';
  children: React.ReactNode;
}) => (
  <NoteRoot
    role={tone === 'error' ? 'alert' : 'status'}
    style={
      tone === 'error'
        ? { color: tokens.errorText }
        : tone === 'info'
          ? { color: tokens.textSecondary }
          : undefined
    }
  >
    {tone === 'info' ? null : (
      <IconAlertTriangle
        size={16}
        style={tone === 'error' ? { color: tokens.errorBorder } : undefined}
      />
    )}
    <div>{children}</div>
  </NoteRoot>
);

const BannerRoot = styled('div')({
  flex: 'none',
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  gap: '10px 16px',
  padding: '12px 16px',
  backgroundColor: tokens.accentTint,
  borderBottom: `1px solid ${tokens.border}`,
  '& a:not(.MuiButtonBase-root)': { color: tokens.accentStrong },
});

/** State of a running operation, shown above every section. */
export const SettingsBanner = ({
  title,
  aside,
  actions,
  error,
  children,
}: {
  title: string;
  aside?: React.ReactNode;
  actions?: React.ReactNode;
  error?: string | undefined;
  children?: React.ReactNode;
}) => (
  <BannerRoot role='status'>
    <div style={{ flex: '1 1 320px', minWidth: 0 }}>
      <SettingLabel style={{ fontWeight: 600 }}>
        {title}
        {aside ? (
          <span
            style={{
              marginLeft: 8,
              fontWeight: 500,
              color: tokens.accentStrong,
              fontVariantNumeric: 'tabular-nums',
            }}
          >
            {aside}
          </span>
        ) : null}
      </SettingLabel>
      {children ? (
        <SettingDescription as='div'>{children}</SettingDescription>
      ) : null}
      {error ? (
        <SettingDescription role='alert' style={{ color: tokens.errorText }}>
          {error}
        </SettingDescription>
      ) : null}
    </div>
    {actions ? (
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>{actions}</div>
    ) : null}
  </BannerRoot>
);

const DiffRoot = styled('div')({
  display: 'grid',
  gridTemplateColumns: '150px minmax(0, 1fr) 16px minmax(0, 1fr)',
  gap: 12,
  alignItems: 'center',
  padding: '10px 0',
  borderBottom: `1px solid ${tokens.divider}`,
  fontSize: 13,
  lineHeight: '20px',
  fontVariantNumeric: 'tabular-nums',
  color: tokens.textMuted,
  '& > span': { whiteSpace: 'pre-line', overflowWrap: 'anywhere' },
  '& > span:last-child': { fontWeight: 500, color: tokens.text },
});

export const SettingDiff = ({
  label,
  from,
  to,
}: {
  label: string;
  from: string;
  to: string;
}) => (
  <DiffRoot>
    <span>{label}</span>
    <span>{from}</span>
    <span aria-hidden>→</span>
    <span>{to}</span>
  </DiffRoot>
);
