import { useState } from 'react';
import { Box, ButtonBase, styled } from '@mui/material';
import { IconAlertTriangle, IconSearch } from '@tabler/icons-react';

import type { SettingsSectionId } from '@/shared/lib/settings-modal';
import {
  FONT_FAMILY,
  scrollbarStyles,
  tokens,
} from '@/shared/ui/clean-minimal/tokens';

import {
  type SearchItem,
  sectionLabel,
  settingsGroups,
} from '../model/sections';

const NARROW = '@media (max-width: 720px)';

const Aside = styled('aside')({
  width: 232,
  flex: 'none',
  display: 'flex',
  flexDirection: 'column',
  minHeight: 0,
  borderRight: `1px solid ${tokens.border}`,
  [NARROW]: {
    width: 'auto',
    maxHeight: '34%',
    borderRight: 0,
    borderBottom: `1px solid ${tokens.border}`,
  },
});
const SearchBox = styled('label')({
  height: 32,
  flex: 'none',
  display: 'flex',
  alignItems: 'center',
  gap: 8,
  margin: '12px 12px 3px',
  padding: '0 10px',
  borderRadius: 8,
  backgroundColor: tokens.surfaceMuted,
  color: tokens.textMuted,
  '&:focus-within': { boxShadow: `0 0 0 2px ${tokens.accentRing}` },
  '& input': {
    flex: 1,
    minWidth: 0,
    padding: 0,
    border: 0,
    outline: 'none',
    background: 'transparent',
    fontFamily: 'inherit',
    fontSize: 13,
    color: tokens.text,
    '&::placeholder': { color: tokens.textMuted, opacity: 1 },
    '&::-webkit-search-cancel-button': { display: 'none' },
  },
});
const Nav = styled('nav')({
  flex: 1,
  minHeight: 0,
  overflowY: 'auto',
  padding: '2px 12px 12px',
  ...scrollbarStyles(),
  scrollbarGutter: 'auto',
});
const Group = styled('div')({
  '& + &::before': {
    content: '""',
    display: 'block',
    height: 1,
    margin: '5px 12px',
    backgroundColor: tokens.border,
  },
});
const Item = styled(ButtonBase)({
  width: '100%',
  minHeight: 30,
  justifyContent: 'flex-start',
  gap: 10,
  margin: '1px 0',
  padding: '0 10px',
  borderRadius: 8,
  fontFamily: FONT_FAMILY,
  fontSize: 13,
  lineHeight: '18px',
  textAlign: 'left',
  color: tokens.text,
  '& > svg': { flex: 'none', color: tokens.iconMuted },
  '&:hover': { backgroundColor: tokens.surfaceMuted },
  '&.Mui-focusVisible': { boxShadow: `0 0 0 2px ${tokens.accent}` },
  '&[aria-current=page]': {
    backgroundColor: tokens.accentSoft,
    color: tokens.accentStrong,
    fontWeight: 600,
    '& > svg:first-of-type': { color: tokens.accentStrong },
  },
});

export function SettingsMenu({
  current,
  items,
  isDirty,
  isOffline,
  go,
}: {
  current: SettingsSectionId;
  items: SearchItem[];
  isDirty: (section: SettingsSectionId) => boolean;
  isOffline: (section: SettingsSectionId) => boolean;
  go: (section: SettingsSectionId, field?: string) => void;
}) {
  const [query, setQuery] = useState('');
  const q = query.trim().toLowerCase();
  const results = q
    ? items.filter(({ section, label, terms }) =>
        [label, terms, sectionLabel(section)]
          .join(' ')
          .toLowerCase()
          .includes(q)
      )
    : [];
  const pick = (item: SearchItem) => {
    setQuery('');
    go(item.section, item.field);
  };
  return (
    <Aside>
      <SearchBox>
        <IconSearch size={15} />
        <input
          type='search'
          value={query}
          placeholder='Поиск'
          aria-label='Поиск настроек'
          onChange={event => setQuery(event.target.value)}
          onKeyDown={event => {
            if (event.key === 'Escape' && query) {
              // The first Escape clears the search, the next one closes.
              event.stopPropagation();
              setQuery('');
            }
            if (event.key === 'Enter' && results[0]) {
              event.preventDefault();
              pick(results[0]);
            }
          }}
        />
      </SearchBox>
      <Nav aria-label='Разделы настроек'>
        {q
          ? results.map(item => (
              <Item
                key={item.section + (item.field ?? '')}
                disableRipple
                onClick={() => pick(item)}
                sx={{ py: '7px', flexDirection: 'column', gap: 0 }}
                style={{ alignItems: 'flex-start' }}
              >
                <span>{item.label}</span>
                <Box
                  component='span'
                  sx={{
                    fontSize: 12,
                    lineHeight: '16px',
                    color: tokens.textMuted,
                  }}
                >
                  {sectionLabel(item.section)}
                </Box>
              </Item>
            ))
          : settingsGroups.map(group => (
              <Group key={group.label} role='group' aria-label={group.label}>
                {group.sections.map(({ id, label, icon: Icon }) => (
                  <Item
                    key={id}
                    disableRipple
                    aria-current={id === current ? 'page' : undefined}
                    onClick={() => go(id)}
                  >
                    <Icon size={18} stroke={1.8} />
                    <span style={{ flex: 1 }}>{label}</span>
                    {isDirty(id) && (
                      <Box
                        component='span'
                        role='img'
                        aria-label='Есть несохранённые изменения'
                        sx={{
                          width: 6,
                          height: 6,
                          borderRadius: '50%',
                          backgroundColor: tokens.accent,
                        }}
                      />
                    )}
                    {isOffline(id) && (
                      <IconAlertTriangle
                        size={15}
                        role='img'
                        aria-label='Менеджер установки не подключён'
                        style={{ color: tokens.warningIcon }}
                      />
                    )}
                  </Item>
                ))}
              </Group>
            ))}
        {q && !results.length && (
          <Box sx={{ p: '6px 10px', color: tokens.textMuted }}>
            Ничего не найдено
          </Box>
        )}
      </Nav>
    </Aside>
  );
}
