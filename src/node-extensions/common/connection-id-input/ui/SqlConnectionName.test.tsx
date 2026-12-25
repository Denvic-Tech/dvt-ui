import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { NodeContentExtensionProps } from '@/app/providers/node-extensions';

import type { NodeDefinition } from '@/shared/gatewayClient';
import { makeConst } from '@/shared/lib/node-input-values';

import { SqlConnectionNameExtension } from '../index';

import { SqlConnectionName } from './SqlConnectionName';

vi.mock('./ConnectionIDInput', () => ({ ConnectionIDInput: () => null }));
vi.mock('@/app/providers/store', () => ({
  useAppSelector: (select: (state: object) => unknown) => select({}),
}));
vi.mock('@/entities/data/db-connection', () => ({
  isBrokenConnection: (connection: { state?: string }) =>
    connection.state === 'invalid',
  selectDbConnectionsEntities: () => ({
    sql: { kind: 'sql', name: 'Reports' },
    file: { kind: 'file', name: 'Other' },
    broken: { kind: 'sql', state: 'invalid', name: 'Broken' },
  }),
}));

const node = (id: string) =>
  ({
    data: { inputValues: { sql_connection_id: makeConst(id) } },
  }) as unknown as NodeContentExtensionProps;

describe('SQL card label', () => {
  afterEach(cleanup);

  it('only activates for extension nodes with a hidden, typed SQL field', () => {
    const definition = {
      extension_name: 'example',
      input_definitions: {
        sql_connection_id: { is_hidden: true, type: 'DB_CONNECTION_ID' },
      },
    } as unknown as NodeDefinition;
    if (SqlConnectionNameExtension.type !== 'node_content_bottom')
      throw Error('Expected content extension');
    expect(SqlConnectionNameExtension.condition(definition)).toBe(true);
    expect(
      SqlConnectionNameExtension.condition({
        ...definition,
        extension_name: null,
      })
    ).toBe(false);
    expect(
      SqlConnectionNameExtension.condition({
        ...definition,
        input_definitions: {},
      })
    ).toBe(false);
  });

  it('uses only available catalog names and never fetches a record', () => {
    const view = render(<SqlConnectionName {...node('sql')} />);
    expect(
      screen.getByText('Сохранённое SQL-подключение · Reports')
    ).toBeTruthy();
    for (const id of ['broken', 'file', 'missing']) {
      view.rerender(<SqlConnectionName {...node(id)} />);
      expect(view.container.textContent).toBe('');
    }
  });
});
