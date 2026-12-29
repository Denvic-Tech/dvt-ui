import { useState } from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { parseGrid } from '../model/cron';

import { CronBuilder } from './CronBuilder';

function Editor({ initial }: { initial: string }) {
  const [value, setValue] = useState(initial);
  return (
    <>
      <CronBuilder value={value} onChange={setValue} />
      <output>{value}</output>
    </>
  );
}
afterEach(cleanup);
describe('cron editor', () => {
  it('changes only minutes of an existing weekly rule', () => {
    render(<Editor initial='15 8 * * MON' />);
    fireEvent.click(screen.getByText('30'));
    expect(screen.getByRole('status').textContent).toBe('30 8 * * MON');
    fireEvent.click(screen.getByText('Custom'));
    expect((screen.getByLabelText('CRON') as HTMLInputElement).value).toBe(
      '30 8 * * MON'
    );
  });
  it('represents midnight and does not assume noon', () => {
    render(<Editor initial='0 0 * * *' />);
    expect(
      screen
        .getAllByText('00')
        .every(b => b.getAttribute('aria-pressed') === 'true')
    ).toBe(true);
  });
  it('leaves unrepresentable rules in Custom until explicit replacement', () => {
    const raw = '7,37 8-18/2 * * MON-FRI';
    render(<Editor initial={raw} />);
    fireEvent.click(screen.getByText('Ежедневно'));
    expect(screen.getByRole('status').textContent).toBe(raw);
    fireEvent.click(screen.getByText('Заменить'));
    expect(screen.getByRole('status').textContent).toBe('0 0 * * *');
  });
  it('keeps the Custom input mounted while editing a custom rule through a representable intermediate value', () => {
    render(<Editor initial='0 9 * * MON-FRI' />);
    const input = screen.getByLabelText('CRON');
    fireEvent.change(input, { target: { value: '0 9 * * MON' } });
    expect(screen.getByLabelText('CRON')).toBe(input);
    fireEvent.change(input, { target: { value: '0 9 * * MON-SAT' } });
    expect(screen.getByRole('status').textContent).toBe('0 9 * * MON-SAT');
  });
  it('preserves the supported hourly and weekly grammar', () => {
    expect(parseGrid('5 * * * *')?.mode).toBe('hourly');
    expect(parseGrid('45 23 * * mon,fri')?.days).toEqual(['MON', 'FRI']);
    expect(parseGrid('12 9 * * *')).toBeNull();
  });
});
