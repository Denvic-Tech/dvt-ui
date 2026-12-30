import { describe, expect, it } from 'vitest';

import { classifySchemaChange } from '../schemaDiff';
import type { MasterFormFieldSpec, MasterFormSchemaSnapshot } from '../types';

const amount: MasterFormFieldSpec = {
  field_id: 'amount',
  name: 'Сумма',
  kind: 'DECIMAL',
  nullable: true,
  has_default: false,
  type_params: { scale: 2 },
};
const label: MasterFormFieldSpec = {
  ...amount,
  field_id: 'label',
  name: 'Название',
  kind: 'STRING',
  type_params: {},
};

function schema(
  fields: MasterFormFieldSpec[],
  keys: string[] = []
): MasterFormSchemaSnapshot {
  return { fields, unique_key_field_ids: keys };
}

describe('classifySchemaChange', () => {
  it('compares normalized descriptions, bounds, defaults, options and keys', () => {
    const choice: MasterFormFieldSpec = {
      ...label,
      kind: 'CHOICE',
      type_params: { options: ['One', 'Two'] },
      description: null,
    };
    const oldAmount = {
      ...amount,
      description: 'Рубли',
      has_default: true,
      default_value: '12.30',
      type_params: { scale: 2, min_value: '1', max_value: '100' },
    };
    const newAmount = {
      ...oldAmount,
      name: ' Сумма ',
      description: ' Рубли ',
      default_value: '12,300',
      type_params: { max_value: '1e2', min_value: 1, scale: 2 },
    };
    const newChoice = {
      ...choice,
      description: ' \u00a0 ',
      default_value: 'Ignored',
      type_params: { options: [' One ', 'Two'] },
    };

    expect(
      classifySchemaChange(
        schema([oldAmount, choice], ['amount', 'label']),
        schema([newAmount, newChoice], ['amount', 'label', 'amount'])
      )
    ).toEqual({
      kind: 'none',
      summary: {
        added: [],
        removed: [],
        renamed: [],
        typeChanged: [],
        nullabilityChanged: [],
        reordered: false,
        rulesOrDescriptionsChanged: false,
      },
    });
  });

  it('reports structural changes and order changes together', () => {
    const oldDate: MasterFormFieldSpec = {
      ...label,
      field_id: 'date',
      name: 'Дата',
    };
    const newDate: MasterFormFieldSpec = {
      ...oldDate,
      kind: 'DATE',
      nullable: false,
    };
    const oldNote = { ...label, field_id: 'note', name: 'Примечание' };
    const newComment = { ...label, field_id: 'comment', name: 'Комментарий' };

    expect(
      classifySchemaChange(
        schema([amount, oldNote, oldDate]),
        schema([
          newDate,
          { ...amount, name: ' Стоимость ', description: 'Рубли' },
          newComment,
        ])
      )
    ).toEqual({
      kind: 'new_version',
      summary: {
        added: ['Комментарий'],
        removed: ['Примечание'],
        renamed: [{ from: 'Сумма', to: 'Стоимость' }],
        typeChanged: ['Дата'],
        nullabilityChanged: ['Дата'],
        reordered: true,
        rulesOrDescriptionsChanged: true,
      },
    });
  });

  it.each([
    [undefined, 0, 'new_version'],
    [null, 2, 'new_version'],
    [2, 1, 'new_version'],
    [2, 4, 'in_place'],
    [2, null, 'in_place'],
    [undefined, null, 'in_place'],
    [2, 2, 'none'],
  ] as const)(
    'classifies scale changes from %s to %s as %s',
    (before, after, kind) => {
      const previous = {
        ...amount,
        type_params: before === undefined ? {} : { scale: before },
      };
      const next = {
        ...amount,
        type_params: after === undefined ? {} : { scale: after },
      };
      const result = classifySchemaChange(schema([previous]), schema([next]));
      expect(result.kind).toBe(kind);
      expect(result.summary.typeChanged).toEqual(
        kind === 'new_version' ? ['Сумма'] : []
      );
    }
  );

  it('classifies only field order and composite key order as in-place changes', () => {
    const original = schema([amount, label], ['amount', 'label']);

    expect(
      classifySchemaChange(
        original,
        schema([label, amount], ['amount', 'label'])
      )
    ).toMatchObject({
      kind: 'in_place',
      summary: { reordered: true, rulesOrDescriptionsChanged: false },
    });
    expect(
      classifySchemaChange(
        original,
        schema([amount, label], ['label', 'amount'])
      )
    ).toMatchObject({
      kind: 'in_place',
      summary: { reordered: false, rulesOrDescriptionsChanged: true },
    });
    expect(
      classifySchemaChange(original, schema([label])).summary.reordered
    ).toBe(false);
  });

  it('treats bounds, options and a new default as in-place rules', () => {
    const choice: MasterFormFieldSpec = {
      ...label,
      kind: 'CHOICE',
      type_params: { options: ['A', 'B'] },
    };
    const original = schema([amount, choice]);
    const next = schema([
      { ...amount, type_params: { scale: 2, max_value: '10' } },
      {
        ...choice,
        has_default: true,
        default_value: 'A',
        type_params: { options: ['B', 'A'] },
      },
    ]);

    expect(classifySchemaChange(original, next)).toMatchObject({
      kind: 'in_place',
      summary: { rulesOrDescriptionsChanged: true },
    });
  });
});

it('versions the transition between plain timestamps and explicit instants in either direction', () => {
  const legacy = schema([{ ...label, kind: 'DATETIME' }]);
  const instants = schema([
    {
      ...label,
      kind: 'DATETIME',
      type_params: { time_semantics: 'instant_v1' },
    },
  ]);
  expect(classifySchemaChange(legacy, instants).kind).toBe('new_version');
  expect(classifySchemaChange(instants, legacy).kind).toBe('new_version');
});
