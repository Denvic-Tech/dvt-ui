import { useState } from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { DataFrameMetadata } from '@/shared/gatewayClient';

import type { DataFrameFilterInputValues } from '../lib/conditions';

import { DataFrameFilterEditor } from './DataFrameFilterEditor';
import { MantineUtcDateTimePicker } from './MantineUtcDateTimePicker';

const { getConnectedInputMetadataMock } = vi.hoisted(() => ({
  getConnectedInputMetadataMock: vi.fn(),
}));

vi.mock('@/features/node/get-node-connections', () => ({
  useNodeConnections: () => ({
    getConnectedInputMetadata: getConnectedInputMetadataMock,
  }),
}));

vi.mock('@/shared/ui/node-input', () => ({
  HighlightedSingleLineFieldV2: ({
    value,
    onChange,
  }: {
    value: string;
    onChange: (nextValue: string) => void;
  }) => (
    <input
      aria-label='expression-input'
      value={value}
      onChange={event => onChange(event.target.value)}
    />
  ),
}));

const metadata: DataFrameMetadata = {
  columns: [
    { name: 'period', dtype: 'DATETIME' },
    { name: 'podrazdmanag', dtype: 'STRING' },
  ],
} as unknown as DataFrameMetadata;

const initialLocalInputData: DataFrameFilterInputValues = {
  conditions: {
    kind: 'and',
    conditions: [
      {
        kind: 'condition',
        left: {
          type: 'column',
          column: 'period',
        },
        operator: '>',
        right: {
          type: 'literal',
          value: '2024-01-01T00:00:00.000Z',
        },
      },
    ],
  },
};

const renderEditor = (initial = initialLocalInputData) => {
  const Wrapper = () => {
    const [localInputData, setLocalInputData] =
      useState<DataFrameFilterInputValues>(initial);

    return (
      <DataFrameFilterEditor
        projectID='project-1'
        id='node-1'
        data={{} as any}
        nodeDefinition={
          { name: 'DataFrameFilter', additional_schema: {} } as any
        }
        isOpen
        localInputData={localInputData}
        setLocalInputData={setLocalInputData}
        variables={[]}
      />
    );
  };

  return render(<Wrapper />);
};

describe('DataFrameFilterEditor', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getConnectedInputMetadataMock.mockReturnValue(metadata);
  });

  it('keeps civil and offset literals editable under an explicit policy', () => {
    renderEditor({
      conditions: {
        kind: 'condition',
        left: { type: 'column', column: 'period' },
        operator: '==',
        datetime_policy: { version: 2, mode: 'strict' },
        right: { type: 'literal', value: '2026-01-05T00:30:00' },
      },
    });
    fireEvent.click(screen.getByText('2026-01-05T00:30:00'));
    const literal = screen.getByDisplayValue('2026-01-05T00:30:00');
    const changed = '2026-01-05T00:30:00.123456+03:00';
    fireEvent.change(literal, { target: { value: changed } });
    fireEvent.keyDown(literal, { key: 'Enter' });
    expect(screen.getByText(changed)).toBeInTheDocument();
  });

  it.each([null, '2026-01-05T00:30:00.123456+03:00'])(
    'leaves an unchanged operand %s intact when closing the calendar',
    initialIsoValue => {
      const onChange = vi.fn();
      render(
        <MantineUtcDateTimePicker
          initialIsoValue={initialIsoValue}
          onPythonDateTimeChange={onChange}
          blurOnEnter
        />
      );
      fireEvent.keyDown(screen.getByRole('textbox'), { key: 'Enter' });
      expect(onChange).not.toHaveBeenCalled();
    }
  );

  it('keeps operand popover paper overflow visible for expression autocomplete', async () => {
    renderEditor();

    const operandButton = screen
      .getAllByRole('button')
      .find(button => button.textContent?.includes('2024-01-01T00:00:00.000Z'));

    expect(operandButton).toBeDefined();

    fireEvent.click(operandButton!);

    await waitFor(() => {
      expect(screen.getByText('Expression')).toBeInTheDocument();
    });

    const popoverPaper = document.querySelector('.MuiPopover-paper');

    expect(popoverPaper).not.toBeNull();
    expect(popoverPaper).toHaveStyle({ overflow: 'visible' });
  });
});
