import React, { useState } from 'react';
import { Box, Stack, Typography } from '@mui/material';

import {
  type CronGrid,
  defaultGrid,
  type GridMode,
  parseGrid,
  serializeGrid,
} from '../model/cron';

import * as S from './styles';

interface CronBuilderProps {
  zone?: string;
  value: string;
  onChange: (cron: string) => void;
}

type Mode = GridMode | 'custom';

const range = (start: number, end: number) =>
  Array.from({ length: end - start + 1 }, (_, i) => start + i);

const daysOfWeek = [
  { val: 'MON', label: 'Пн' },
  { val: 'TUE', label: 'Вт' },
  { val: 'WED', label: 'Ср' },
  { val: 'THU', label: 'Чт' },
  { val: 'FRI', label: 'Пт' },
  { val: 'SAT', label: 'Сб' },
  { val: 'SUN', label: 'Вс' },
];

export const CronBuilder: React.FC<CronBuilderProps> = ({
  value,
  onChange,
  zone = 'UTC',
}) => {
  const [custom, setCustom] = useState(() => !parseGrid(value));
  const [lossy, setLossy] = useState<GridMode | null>(null);
  const parsed = parseGrid(value);
  const grid = parsed ?? defaultGrid;
  const mode: Mode = custom || !parsed ? 'custom' : grid.mode;
  const update = (change: Partial<CronGrid>) =>
    onChange(serializeGrid({ ...grid, ...change }));
  const handleMinuteClick = (minute: number) => update({ minute });
  const handleHourClick = (hour: number) => update({ hour });
  const handleDayClick = (day: string) => {
    const days = grid.days.includes(day)
      ? grid.days.filter(d => d !== day)
      : [...grid.days, day];
    if (days.length) update({ days });
  };
  const changeMode = (next: GridMode) => {
    setLossy(null);
    setCustom(false);
    if (parsed?.mode !== next)
      update({
        mode: next,
        minute: next !== 'hourly' && grid.minute % 15 !== 0 ? 0 : grid.minute,
      });
  };
  const handleModeToggle = (next: Mode) => {
    setLossy(null);
    if (next === 'custom') setCustom(true);
    else if (
      !parsed ||
      (grid.mode !== next &&
        (custom || (next !== 'hourly' && grid.minute % 15 !== 0)))
    )
      setLossy(next);
    else changeMode(next);
  };

  return (
    <S.CronContainer>
      <Typography variant='caption'>Время запуска · {zone}</Typography>
      <S.TabsContainer>
        <S.Tab
          type='button'
          aria-pressed={mode === 'hourly'}
          active={mode === 'hourly'}
          onClick={() => handleModeToggle('hourly')}
        >
          Ежечасно
        </S.Tab>
        <S.Tab
          type='button'
          aria-pressed={mode === 'daily'}
          active={mode === 'daily'}
          onClick={() => handleModeToggle('daily')}
        >
          Ежедневно
        </S.Tab>
        <S.Tab
          type='button'
          aria-pressed={mode === 'weekly'}
          active={mode === 'weekly'}
          onClick={() => handleModeToggle('weekly')}
        >
          Еженедельно
        </S.Tab>
        <S.Tab
          type='button'
          aria-pressed={mode === 'custom'}
          active={mode === 'custom'}
          onClick={() => handleModeToggle('custom')}
        >
          Custom
        </S.Tab>
      </S.TabsContainer>
      {lossy && (
        <Box role='alert'>
          При переходе к сетке выражение изменится на{' '}
          {serializeGrid({
            ...grid,
            mode: lossy,
            minute:
              lossy !== 'hourly' && grid.minute % 15 !== 0 ? 0 : grid.minute,
          })}
          .
          <button type='button' onClick={() => changeMode(lossy)}>
            Заменить
          </button>
          <button type='button' onClick={() => setLossy(null)}>
            Оставить
          </button>
        </Box>
      )}

      {/* Выбор времени для Daily и Weekly */}
      {(mode === 'daily' || mode === 'weekly') && (
        <Stack spacing={2}>
          <Box>
            <S.Label>ЧАСЫ</S.Label>
            <S.GridContainer style={{ gridTemplateColumns: 'repeat(8, 1fr)' }}>
              {range(0, 23).map(h => (
                <S.GridItem
                  key={h}
                  type='button'
                  aria-pressed={grid.hour === h}
                  selected={grid.hour === h}
                  onClick={() => handleHourClick(h)}
                >
                  {h.toString().padStart(2, '0')}
                </S.GridItem>
              ))}
            </S.GridContainer>
          </Box>
          <Box>
            <S.Label>МИНУТЫ</S.Label>
            <S.GridContainer style={{ gridTemplateColumns: 'repeat(4, 1fr)' }}>
              {[0, 15, 30, 45].map(m => (
                <S.GridItem
                  key={m}
                  type='button'
                  aria-pressed={grid.minute === m}
                  selected={grid.minute === m}
                  onClick={() => handleMinuteClick(m)}
                >
                  {m.toString().padStart(2, '0')}
                </S.GridItem>
              ))}
            </S.GridContainer>
          </Box>
        </Stack>
      )}

      {/* Выбор минуты для Hourly */}
      {mode === 'hourly' && (
        <Box>
          <S.Label>МИНУТА КАЖДОГО ЧАСА</S.Label>
          <S.GridContainer style={{ gridTemplateColumns: 'repeat(6, 1fr)' }}>
            {range(0, 55)
              .filter(n => n % 5 === 0)
              .map(m => (
                <S.GridItem
                  key={m}
                  type='button'
                  aria-pressed={grid.minute === m}
                  selected={grid.minute === m}
                  onClick={() => handleMinuteClick(m)}
                >
                  {m.toString().padStart(2, '0')}
                </S.GridItem>
              ))}
          </S.GridContainer>
        </Box>
      )}

      {/* Дни недели для Weekly */}
      {mode === 'weekly' && (
        <Box mt={1}>
          <S.Label>ДНИ НЕДЕЛИ</S.Label>
          <S.GridContainer style={{ gridTemplateColumns: 'repeat(7, 1fr)' }}>
            {daysOfWeek.map(d => (
              <S.GridItem
                key={d.val}
                type='button'
                aria-pressed={grid.days.includes(d.val)}
                selected={grid.days.includes(d.val)}
                onClick={() => handleDayClick(d.val)}
              >
                {d.label}
              </S.GridItem>
            ))}
          </S.GridContainer>
        </Box>
      )}

      {/* Custom ввод */}
      {mode === 'custom' && (
        <Box>
          <S.Label>CRON ВЫРАЖЕНИЕ</S.Label>
          <S.Input
            aria-label='CRON'
            value={value}
            onChange={e => {
              setLossy(null);
              onChange(e.target.value);
            }}
            placeholder='* * * * *'
          />
          <Typography variant='caption'>
            Пять полей. 0 — понедельник. Используйте MON–SUN.
          </Typography>
        </Box>
      )}

      {/* Превью результата */}
      {mode !== 'custom' && (
        <Box
          sx={{
            mt: 2,
            p: 1.5,
            bgcolor: S.colors.indigo100,
            borderRadius: 2,
            border: `1px dashed ${S.colors.indigo500}`,
            display: 'flex',
            justifyContent: 'center',
          }}
        >
          <Typography
            variant='caption'
            sx={{
              color: S.colors.indigo600,
              fontWeight: 700,
              fontFamily: 'monospace',
            }}
          >
            Результат: {value}
          </Typography>
        </Box>
      )}
    </S.CronContainer>
  );
};
