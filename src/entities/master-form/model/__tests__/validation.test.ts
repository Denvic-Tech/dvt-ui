import { describe, expect, it } from 'vitest';

import type {
  MasterFormFieldKind,
  MasterFormFieldSpec,
  MasterFormFieldTypeParams,
} from '../types';
import { validateCell, validateTableRows } from '../validation';

function field(
  kind: MasterFormFieldKind,
  overrides: Partial<MasterFormFieldSpec> = {}
): MasterFormFieldSpec {
  return {
    field_id: kind.toLowerCase(),
    name: kind,
    kind,
    nullable: true,
    has_default: false,
    type_params: {},
    ...overrides,
  };
}

describe('validateCell', () => {
  it('uses defaults only on request and preserves whitespace in text', () => {
    const text = field('STRING', {
      nullable: false,
      has_default: true,
      default_value: ' default ',
    });
    expect(validateCell(text, '')).toEqual({
      canonicalValue: '',
      issue: { code: 'REQUIRED', message: 'Поле обязательно для заполнения' },
    });
    expect(validateCell(text, '', { applyDefault: true })).toEqual({
      canonicalValue: ' default ',
      issue: null,
    });
    expect(validateCell(text, ' \u00a0 ')).toEqual({
      canonicalValue: ' \u00a0 ',
      issue: null,
    });
    expect(validateCell(field('INT'), ' \u00a0 ')).toEqual({
      canonicalValue: null,
      issue: null,
    });
  });

  it.each<[MasterFormFieldKind, MasterFormFieldTypeParams, unknown, unknown]>([
    ['STRING', { max_length: 1 }, '😀', '😀'],
    ['INT', { min_value: -7 }, ' -007 ', -7],
    ['INT', {}, '9007199254740993', '9007199254740993'],
    ['DECIMAL', { scale: 2 }, ' \u00a01\u00a0234,500\u00a0 ', '1234.50'],
    [
      'DECIMAL',
      { scale: 2 },
      '123456789012345678901234567890.9500',
      '123456789012345678901234567890.95',
    ],
    ['DECIMAL', { scale: 2 }, '-0.0000', '0.00'],
    ['DECIMAL', { scale: 0 }, '-4.200e1', '-42'],
    ['DECIMAL', { min_value: '0.10', max_value: '0.10' }, '0.1000', '0.1'],
    ['CHOICE', { options: ['WH-01'] }, ' WH-01 ', 'WH-01'],
    ['CHOICE', { options: ['1'] }, 1, '1'],
    ['DATE', {}, '29.02.2028', '2028-02-29'],
    ['DATE', {}, '2026-12-10T00:00:00', '2026-12-10'],
    ['DATETIME', {}, '10.12.2026', '2026-12-10T00:00:00'],
    ['DATETIME', {}, '1.2.2026 1:02', '2026-02-01T01:02:00'],
    ['DATETIME', {}, '2026-12-10 01:02:03,9Z', '2026-12-10T01:02:03'],
    ['DATETIME', {}, '2026-12-10T01:02+02:00', '2026-12-09T23:02:00'],
    ['DATETIME', {}, new Date('2026-12-10T01:02:03Z'), '2026-12-10T01:02:03'],
  ])(
    'canonicalizes %s values with rules %j (%s)',
    (kind, type_params, raw, expected) => {
      expect(validateCell(field(kind, { type_params }), raw)).toEqual({
        canonicalValue: expected,
        issue: null,
      });
    }
  );

  it.each([
    ...[true, 1, ' TRUE ', '1', 'YES', 'y', 't', ' Да ', 'Истина'].map(raw => [
      raw,
      true,
    ]),
    ...[false, 0, ' FALSE ', '0', 'no', 'n', 'f', ' Нет ', 'Ложь'].map(raw => [
      raw,
      false,
    ]),
  ])('recognizes the boolean alias %s', (raw, expected) => {
    expect(validateCell(field('BOOLEAN'), raw)).toEqual({
      canonicalValue: expected,
      issue: null,
    });
  });

  it.each<[MasterFormFieldKind, MasterFormFieldTypeParams, unknown, string]>([
    ['STRING', { max_length: 2 }, 'abc', 'TOO_LONG'],
    ['STRING', {}, { name: 'text' }, 'INVALID_TYPE'],
    ['INT', {}, true, 'INVALID_TYPE'],
    ['INT', {}, '42.0', 'INVALID_TYPE'],
    [
      'INT',
      { max_value: '9007199254740998' },
      '9007199254740999',
      'OUT_OF_RANGE',
    ],
    ['DECIMAL', {}, false, 'INVALID_TYPE'],
    ['DECIMAL', {}, 'NaN', 'INVALID_TYPE'],
    ['DECIMAL', {}, '1,234.0', 'INVALID_TYPE'],
    ['DECIMAL', { scale: 2 }, '12.30000001', 'SCALE_EXCEEDED'],
    [
      'DECIMAL',
      { min_value: '123456789.000000000000001' },
      '123456789',
      'OUT_OF_RANGE',
    ],
    ['DECIMAL', { max_value: '-5.11' }, '-5.1', 'OUT_OF_RANGE'],
    ['BOOLEAN', {}, 2, 'INVALID_TYPE'],
    ['CHOICE', { options: ['WH-01'] }, ' wh-01 ', 'INVALID_CHOICE'],
    ['DATE', {}, '2026-12-10T01:00:00', 'INVALID_TYPE'],
    ['DATE', {}, '31.02.2026', 'INVALID_TYPE'],
    ['DATE', {}, '0000-01-01', 'INVALID_TYPE'],
    ['DATETIME', {}, '2026-12-10T25:00', 'INVALID_TYPE'],
  ])(
    'returns the original %s input with rules %j (%s)',
    (kind, type_params, raw, code) => {
      const result = validateCell(field(kind, { type_params }), raw);
      expect(result.canonicalValue).toBe(raw);
      expect(result.issue?.code).toBe(code);
      expect(result.issue?.message).toMatch(/[А-Яа-я]/);
    }
  );
});

describe('validateTableRows', () => {
  const quantity = field('INT', {
    field_id: 'quantity',
    name: 'Количество',
    has_default: true,
    default_value: 2,
  });
  const location = field('CHOICE', {
    field_id: 'location',
    name: 'Склад',
    type_params: { options: ['WH-01'] },
  });
  const note = field('STRING', { field_id: 'note' });

  it('flags every colliding canonical key, including partial keys', () => {
    const result = validateTableRows(
      {
        fields: [location, quantity, note],
        unique_key_field_ids: ['location', 'quantity'],
      },
      [
        {
          row_id: 'a',
          values_by_field_id: { location: 'WH-01', quantity: '01', note: [] },
        },
        {
          row_id: 'b',
          values_by_field_id: { location: ' WH-01 ', quantity: 1 },
        },
        { values_by_field_id: { location: 'WH-01', quantity: '+1' } },
        { values_by_field_id: { location: 'WH-01', quantity: 2 } },
        { values_by_field_id: { location: 'WH-01' } },
        { values_by_field_id: { location: 'WH-01', quantity: ' ' } },
        { values_by_field_id: {} },
        { values_by_field_id: {} },
        { values_by_field_id: { location: 'WH-01', quantity: 'bad' } },
        { values_by_field_id: { location: 'WH-01', quantity: 'bad' } },
      ]
    );

    expect(result.canonicalRows[1]).toEqual({
      location: 'WH-01',
      quantity: 1,
      note: null,
    });
    expect(
      result.issues
        .filter(issue => issue.code === 'INVALID_TYPE')
        .map(issue => issue.row_index)
    ).toEqual([0, 8, 9]);
    const duplicates = result.issues.filter(
      issue => issue.code === 'DUPLICATE_UNIQUE_KEY'
    );
    expect(duplicates.map(issue => issue.row_index)).toEqual([0, 1, 2, 4, 5]);
    expect(duplicates[1]).toMatchObject({
      row_id: 'b',
      field_id: 'location',
      field_name: 'Склад',
      raw_value: ' WH-01 ',
    });
    expect(duplicates[2].row_id).toBeNull();
  });

  it('optionally applies defaults and ignores fields outside the schema', () => {
    const result = validateTableRows(
      { fields: [quantity], unique_key_field_ids: ['quantity'] },
      [
        { values_by_field_id: { ignored: true } },
        { values_by_field_id: { quantity: '2' } },
      ],
      { applyDefaults: true }
    );
    expect(result.canonicalRows).toEqual([{ quantity: 2 }, { quantity: 2 }]);
    expect(result.issues.map(issue => issue.code)).toEqual([
      'DUPLICATE_UNIQUE_KEY',
      'DUPLICATE_UNIQUE_KEY',
    ]);
  });
});

it('requires explicit offsets for instant fields, normalizes defaults and detects key collisions', () => {
  const instant = field('DATETIME', {
    type_params: { time_semantics: 'instant_v1' },
    has_default: true,
    default_value: '2026-01-05T00:30:00+03:00',
  });
  for (const invalid of [
    '2026-01-05',
    '2026-01-05T00:30:00',
    '2026-01-05T00:30:00.333Z',
    '2026-01-05T00:30:00+00:70',
  ]) {
    expect(validateCell(instant, invalid).issue?.code).toBe('INVALID_INSTANT');
  }
  const result = validateTableRows(
    { fields: [instant], unique_key_field_ids: ['datetime'] },
    [
      { values_by_field_id: {} },
      { values_by_field_id: { datetime: '2026-01-04T21:30:00Z' } },
    ],
    { applyDefaults: true }
  );
  expect(result.canonicalRows[0]?.['datetime']).toBe('2026-01-04T21:30:00Z');
  expect(result.issues.map(x => x.code)).toEqual([
    'DUPLICATE_UNIQUE_KEY',
    'DUPLICATE_UNIQUE_KEY',
  ]);
});
