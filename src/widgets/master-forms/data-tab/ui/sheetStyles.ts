import { alpha, type Theme } from '@mui/material/styles';

import { GUTTER, HEADER_HEIGHT, ROW_HEIGHT } from './useSheetViewport';

export const sheetStyles = ({ palette }: Theme) => {
  const accent = palette.primary.main;
  const surface = palette.background.paper;
  const tint = (color: string, opacity: number) => ({
    backgroundImage:
      'linear-gradient(' +
      alpha(color, opacity) +
      ',' +
      alpha(color, opacity) +
      ')',
  });
  return {
    '--selection': accent,
    position: 'relative',
    isolation: 'isolate',
    flex: '1 1 0px',
    minWidth: 0,
    minHeight: HEADER_HEIGHT + 3 * ROW_HEIGHT,
    overflow: 'auto',
    overscrollBehavior: 'contain',
    userSelect: 'none',
    outline: 'none',
    backgroundColor: surface,
    fontSize: 13,
    color: palette.text.primary,
    fontVariantNumeric: 'tabular-nums',
    '& [role=row]': {
      display: 'flex',
      minWidth: '100%',
      height: ROW_HEIGHT,
      position: 'absolute',
      left: 0,
    },
    '& [data-header], & [data-footer]': {
      position: 'sticky',
      left: 'auto',
      flexShrink: 0,
      zIndex: 5,
    },
    '& [data-header]': {
      top: 0,
      height: HEADER_HEIGHT,
    },
    '& [data-footer]': {
      bottom: 0,
      mt: 'auto',
    },
    '& [role=row] > div': {
      boxSizing: 'border-box',
      flex: '0 0 auto',
      display: 'flex',
      alignItems: 'center',
      position: 'relative',
      backgroundColor: surface,
      borderBottom: '1px solid ' + palette.divider,
      borderRight: '1px solid ' + palette.divider,
      px: 1,
      gap: 0.5,
      cursor: 'cell',
    },
    '& [role=row] > [role=rowheader], & [role=row] > [role=columnheader]': {
      ...tint(palette.text.primary, 0.035),
      fontSize: 12,
      fontWeight: 500,
      color: palette.text.secondary,
      justifyContent: 'center',
    },
    '& [role=row] > [role=rowheader], & [role=row] > [data-corner]': {
      position: 'sticky',
      left: 0,
      zIndex: 3,
      width: GUTTER,
    },
    '& [role=row] > [data-frozen]': {
      borderRightWidth: 2,
    },
    '& [data-footer] > div': {
      ...tint(palette.text.primary, 0.035),
      borderTop: '1px solid ' + palette.divider,
      fontWeight: 600,
      justifyContent: 'flex-end',
      cursor: 'default',
    },
    '& [role=row] > [aria-disabled=true]': {
      flex: '1 1 0',
      minWidth: 0,
      cursor: 'default',
      color: palette.text.disabled,
      ...tint(palette.text.primary, 0.035),
    },
    '& [data-header] > [aria-disabled=true]': {
      alignItems: 'flex-start',
      pt: '6px',
      ...tint(palette.text.primary, 0.06),
    },
    '& [data-truncate]': {
      whiteSpace: 'nowrap',
      textOverflow: 'ellipsis',
      overflow: 'hidden',
      minWidth: 0,
    },
    '& [data-letter]': {
      fontSize: 10,
      lineHeight: '13px',
      textAlign: 'center',
      fontWeight: 500,
    },
    '& [data-name]': {
      display: 'flex',
      alignItems: 'center',
      gap: 0.5,
      minWidth: 0,
      color: palette.text.primary,
      lineHeight: '19px',
      fontWeight: 600,
    },
    '& [data-resize]': {
      position: 'absolute',
      width: 6,
      top: 0,
      right: -2,
      height: '100%',
      cursor: 'col-resize',
      zIndex: 1,
      '&:hover': { backgroundColor: alpha(accent, 0.35) },
    },
    '& [role=row] > [aria-selected=true]': tint(accent, 0.1),
    '& [role=row] > [data-highlight]': {
      ...tint(accent, 0.13),
      color: accent,
      fontWeight: 600,
    },
    '& [role=row] > [data-active]': {
      backgroundImage: 'none',
      outline: '2px solid ' + accent,
      outlineOffset: '-2px',
    },
    '& [role=row] > [data-fill]': tint(accent, 0.17),
    '& [role=row] > [aria-invalid=true]': {
      ...tint(palette.error.main, 0.09),
      '&::after': {
        content: '""',
        position: 'absolute',
        right: 0,
        top: 0,
        borderTop: '7px solid ' + palette.error.main,
        borderLeft: '7px solid transparent',
      },
    },
    '& [data-handle]': {
      position: 'absolute',
      width: 10,
      height: 10,
      cursor: 'crosshair',
      right: 0,
      bottom: 0,
      border: '1px solid ' + surface,
      borderRadius: 1,
      backgroundColor: accent,
    },
    '& [data-editor]': {
      position: 'absolute',
      inset: 0,
      cursor: 'text',
      userSelect: 'text',
    },
    '& [data-editor] .MuiOutlinedInput-root': {
      borderRadius: 0,
      boxShadow: 'none',
      minHeight: 0,
      height: ROW_HEIGHT - 1,
      fontSize: 13,
      '& input': { px: 1 },
      '&.Mui-focused fieldset': { borderWidth: 2, borderColor: accent },
    },
  };
};
