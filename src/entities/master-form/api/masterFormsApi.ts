import { createApi, fakeBaseQuery } from '@reduxjs/toolkit/query/react';

import type {
  ExcelCommitRequest,
  ExcelImportMode,
  ExcelInferenceResponse,
  ExcelPreviewResponse,
  FormRowsSnapshotResponse,
  MasterFormCreateRequest,
  MasterFormDetailsSchema,
  MasterFormSummarySchema,
  MasterFormUpdateMetaRequest,
  MasterFormVersionReadSchema,
  PublishFormDraftRequest,
  RestoreFormVersionRequest,
  RowBatchPatchRequest,
  SaveFormSchemaRequest,
  SchemaSaveOutcomeResponse,
} from '@/shared/gatewayClient';
import { client } from '@/shared/gatewayClient';
import type { ApiErrorPayload } from '@/shared/lib/errors';
import { ApiError, isApiError, toApiErrorPayload } from '@/shared/lib/errors';

const toLocalApiError = (
  error: unknown,
  fallbackMessage: string
): ApiErrorPayload => {
  const payload = toApiErrorPayload(error, fallbackMessage);
  return {
    ...payload,
    meta: {
      ...(payload.meta ?? {}),
      handledLocally: true,
    },
  };
};

const parseDispositionFileName = (
  header: string | undefined,
  fallback: string
): string => {
  if (!header) {
    return fallback;
  }
  const utf8Match = /filename\*=UTF-8''([^;\s]+)/i.exec(header);
  if (utf8Match?.[1]) {
    try {
      return decodeURIComponent(utf8Match[1]);
    } catch {
      // fall through
    }
  }
  const plainMatch = /filename="?([^";]+)"?/i.exec(header);
  return plainMatch?.[1]?.trim() || fallback;
};

export interface ListMasterFormsArg {
  search?: string;
  organizationId?: string | null;
  limit?: number;
}

export interface GetMasterFormRowsArg {
  formId: string;
  versionNumber?: number | null;
  includeMigrating?: boolean;
  limit?: number;
}

export interface PreviewMasterFormExcelArg {
  formId: string;
  file: File | Blob;
  importMode?: ExcelImportMode;
  sheetName?: string | null;
  headerRow?: number;
  columnMapping?: Record<string, string> | null;
  targetVersionNumber?: number | null;
}

export interface ExportMasterFormExcelResult {
  blob: Blob;
  fileName: string;
}

export const downloadMasterFormExcel = async (params: {
  formId: string;
  versionNumber?: number | null;
  templateOnly?: boolean;
  fallbackFileName?: string;
}): Promise<ExportMasterFormExcelResult> => {
  try {
    const response = await client.get<Blob, unknown, true>({
      url: `/master-forms/${encodeURIComponent(params.formId)}/excel/export`,
      query: {
        version_number: params.versionNumber ?? undefined,
        template_only: params.templateOnly ?? false,
      },
      responseType: 'blob',
      throwOnError: true,
      silent: true,
    });
    const headers = response.headers as Record<string, unknown> | undefined;
    const rawHeader =
      typeof headers?.['content-disposition'] === 'string'
        ? headers['content-disposition']
        : typeof headers?.['Content-Disposition'] === 'string'
          ? headers['Content-Disposition']
          : undefined;
    const blob =
      response.data instanceof Blob
        ? response.data
        : new Blob([response.data as unknown as BlobPart], {
            type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          });
    return {
      blob,
      fileName: parseDispositionFileName(
        rawHeader,
        params.fallbackFileName ?? 'master-form.xlsx'
      ),
    };
  } catch (error) {
    if (isApiError(error) && error.payload.meta?.['raw'] instanceof Blob) {
      try {
        const parsed = JSON.parse(
          await (error.payload.meta['raw'] as Blob).text()
        ) as Record<string, unknown>;
        const message =
          (typeof parsed['message'] === 'string' && parsed['message']) ||
          (typeof parsed['detail'] === 'string' && parsed['detail']) ||
          error.payload.message;
        throw new ApiError({
          ...error.payload,
          message,
          meta: { ...error.payload.meta, raw: parsed },
        });
      } catch (inner) {
        if (inner instanceof ApiError) {
          throw inner;
        }
      }
    }
    throw error;
  }
};

// Multipart binary fields are modeled as strings by the generated request validator.
function workbookBody({
  file,
  ...settings
}: {
  file: File;
  sheet_name?: string;
  header_row?: number;
  payload_json?: string;
  organization_id?: string;
}) {
  const body = new FormData();
  body.append('file', file);
  for (const [name, value] of Object.entries(settings)) {
    if (value != null) body.append(name, String(value));
  }
  return body;
}

export const masterFormsApi = createApi({
  reducerPath: 'masterFormsApi',
  keepUnusedDataFor: 0,
  baseQuery: fakeBaseQuery<ApiErrorPayload>(),
  tagTypes: [
    'MasterFormList',
    'MasterForm',
    'MasterFormVersions',
    'MasterFormRows',
  ],
  endpoints: build => ({
    listMasterForms: build.query<
      MasterFormSummarySchema[],
      ListMasterFormsArg | void
    >({
      providesTags: result => [
        'MasterFormList',
        ...(result ?? []).map(item => ({
          type: 'MasterForm' as const,
          id: item.form.id,
        })),
      ],
      queryFn: async (arg, api) => {
        try {
          const response = await client.masterForms.get(
            {
              query: {
                search: arg?.search?.trim() || null,
                organization_id: arg?.organizationId ?? null,
                limit: arg?.limit ?? 200,
              },
            },
            { signal: api.signal, silent: true }
          );
          return { data: response.data };
        } catch (error) {
          return {
            error: toLocalApiError(
              error,
              'Не удалось загрузить список мастер-форм.'
            ),
          };
        }
      },
    }),

    getMasterForm: build.query<MasterFormDetailsSchema, string>({
      providesTags: (_res, _err, formId) => [
        { type: 'MasterForm', id: formId },
      ],
      queryFn: async (formId, api) => {
        try {
          const response = await client.masterForms
            .formId(formId)
            .get(undefined, { signal: api.signal, silent: true });
          return { data: response.data };
        } catch (error) {
          return {
            error: toLocalApiError(error, 'Не удалось загрузить мастер-форму.'),
          };
        }
      },
    }),

    listMasterFormVersions: build.query<MasterFormVersionReadSchema[], string>({
      providesTags: (_res, _err, formId) => [
        { type: 'MasterFormVersions', id: formId },
      ],
      queryFn: async (formId, api) => {
        try {
          const response = await client.masterForms
            .formId(formId)
            .versions.get(undefined, { signal: api.signal, silent: true });
          return { data: response.data };
        } catch (error) {
          return {
            error: toLocalApiError(
              error,
              'Не удалось загрузить историю версий.'
            ),
          };
        }
      },
    }),

    getMasterFormRows: build.query<
      FormRowsSnapshotResponse,
      GetMasterFormRowsArg
    >({
      providesTags: (_res, _err, arg) => [
        { type: 'MasterFormRows', id: arg.formId },
      ],
      queryFn: async (arg, api) => {
        try {
          const response = await client.masterForms.formId(arg.formId).rows.get(
            {
              query: {
                version_number: arg.versionNumber ?? null,
                include_migrating: arg.includeMigrating ?? false,
                ...(arg.limit !== undefined ? { limit: arg.limit } : {}),
              },
            },
            { signal: api.signal, silent: true }
          );
          return { data: response.data };
        } catch (error) {
          return {
            error: toLocalApiError(
              error,
              'Не удалось загрузить строки мастер-формы.'
            ),
          };
        }
      },
    }),

    inferMasterFormExcel: build.mutation<
      ExcelInferenceResponse,
      {
        file: File;
        sheet_name?: string;
        header_row?: number;
        organization_id?: string;
      }
    >({
      queryFn: async (arg, api) => {
        try {
          const response = await client.post<
            ExcelInferenceResponse,
            unknown,
            true
          >({
            url: '/master-forms/excel/infer',
            body: workbookBody(arg),
            signal: api.signal,
            silent: true,
            throwOnError: true,
          });
          return { data: response.data };
        } catch (error) {
          return {
            error: toLocalApiError(
              error,
              'Не удалось определить столбцы Excel.'
            ),
          };
        }
      },
    }),
    createMasterFormFromExcel: build.mutation<
      MasterFormDetailsSchema,
      {
        file: File;
        sheet_name: string;
        header_row: number;
        payload_json: string;
      }
    >({
      invalidatesTags: ['MasterFormList'],
      queryFn: async arg => {
        try {
          const response = await client.post<
            MasterFormDetailsSchema,
            unknown,
            true
          >({
            url: '/master-forms/excel/create',
            body: workbookBody(arg),
            silent: true,
            throwOnError: true,
          });
          return { data: response.data };
        } catch (error) {
          return {
            error: toLocalApiError(
              error,
              'Не удалось создать мастер-форму из Excel.'
            ),
          };
        }
      },
    }),

    createMasterForm: build.mutation<
      MasterFormDetailsSchema,
      MasterFormCreateRequest
    >({
      invalidatesTags: ['MasterFormList'],
      queryFn: async body => {
        try {
          const response = await client.masterForms.post(
            { body },
            { silent: true }
          );
          return { data: response.data };
        } catch (error) {
          return {
            error: toLocalApiError(error, 'Не удалось создать мастер-форму.'),
          };
        }
      },
    }),

    updateMasterFormMeta: build.mutation<
      MasterFormDetailsSchema,
      { formId: string; body: MasterFormUpdateMetaRequest }
    >({
      invalidatesTags: (_res, _err, arg) => [
        'MasterFormList',
        { type: 'MasterForm', id: arg.formId },
        { type: 'MasterFormRows', id: arg.formId },
      ],
      queryFn: async ({ formId, body }) => {
        try {
          const response = await client.masterForms
            .formId(formId)
            .patch({ body }, { silent: true });
          return { data: response.data };
        } catch (error) {
          return {
            error: toLocalApiError(error, 'Не удалось обновить мастер-форму.'),
          };
        }
      },
    }),

    deleteMasterForm: build.mutation<null, string>({
      invalidatesTags: (_res, _err, formId) => [
        'MasterFormList',
        { type: 'MasterForm', id: formId },
      ],
      queryFn: async formId => {
        try {
          await client.masterForms
            .formId(formId)
            .delete(undefined, { silent: true });
          return { data: null };
        } catch (error) {
          return {
            error: toLocalApiError(error, 'Не удалось удалить мастер-форму.'),
          };
        }
      },
    }),

    saveMasterFormSchema: build.mutation<
      SchemaSaveOutcomeResponse,
      { formId: string; body: SaveFormSchemaRequest }
    >({
      invalidatesTags: (_res, _err, arg) => [
        'MasterFormList',
        { type: 'MasterForm', id: arg.formId },
        { type: 'MasterFormVersions', id: arg.formId },
        { type: 'MasterFormRows', id: arg.formId },
      ],
      queryFn: async ({ formId, body }) => {
        try {
          const response = await client.masterForms
            .formId(formId)
            .schema.post({ body }, { silent: true });
          return { data: response.data };
        } catch (error) {
          return {
            error: toLocalApiError(
              error,
              'Не удалось сохранить схему мастер-формы.'
            ),
          };
        }
      },
    }),

    updateMasterFormVersionTag: build.mutation<
      MasterFormVersionReadSchema,
      { formId: string; versionNumber: number; versionTag: string | null }
    >({
      invalidatesTags: (_res, _err, arg) => [
        'MasterFormList',
        { type: 'MasterForm', id: arg.formId },
        { type: 'MasterFormVersions', id: arg.formId },
        { type: 'MasterFormRows', id: arg.formId },
      ],
      queryFn: async ({ formId, versionNumber, versionTag }) => {
        try {
          const response = await client.masterForms
            .formId(formId)
            .versions.versionNumber(versionNumber)
            .tag.patch({ body: { version_tag: versionTag } }, { silent: true });
          return { data: response.data };
        } catch (error) {
          return {
            error: toLocalApiError(error, 'Не удалось обновить тег версии.'),
          };
        }
      },
    }),

    restoreMasterFormVersion: build.mutation<
      SchemaSaveOutcomeResponse,
      { formId: string; versionNumber: number; body: RestoreFormVersionRequest }
    >({
      invalidatesTags: (_res, _err, arg) => [
        'MasterFormList',
        { type: 'MasterForm', id: arg.formId },
        { type: 'MasterFormVersions', id: arg.formId },
        { type: 'MasterFormRows', id: arg.formId },
      ],
      queryFn: async ({ formId, versionNumber, body }) => {
        try {
          const response = await client.masterForms
            .formId(formId)
            .versions.versionNumber(versionNumber)
            .restore.post({ body }, { silent: true });
          return { data: response.data };
        } catch (error) {
          return {
            error: toLocalApiError(
              error,
              'Не удалось восстановить структуру версии.'
            ),
          };
        }
      },
    }),

    publishMasterFormDraft: build.mutation<
      MasterFormVersionReadSchema,
      { formId: string; body?: PublishFormDraftRequest }
    >({
      invalidatesTags: (_res, _err, arg) => [
        'MasterFormList',
        { type: 'MasterForm', id: arg.formId },
        { type: 'MasterFormVersions', id: arg.formId },
        { type: 'MasterFormRows', id: arg.formId },
      ],
      queryFn: async ({ formId, body }) => {
        try {
          const response = await client.masterForms
            .formId(formId)
            .draft.publish.post({ body: body ?? {} }, { silent: true });
          return { data: response.data };
        } catch (error) {
          return {
            error: toLocalApiError(
              error,
              'Не удалось опубликовать черновик версии.'
            ),
          };
        }
      },
    }),

    discardMasterFormDraft: build.mutation<null, string>({
      invalidatesTags: (_res, _err, formId) => [
        'MasterFormList',
        { type: 'MasterForm', id: formId },
        { type: 'MasterFormVersions', id: formId },
        { type: 'MasterFormRows', id: formId },
      ],
      queryFn: async formId => {
        try {
          await client.masterForms
            .formId(formId)
            .draft.delete(undefined, { silent: true });
          return { data: null };
        } catch (error) {
          return {
            error: toLocalApiError(
              error,
              'Не удалось отменить черновик версии.'
            ),
          };
        }
      },
    }),

    patchMasterFormRows: build.mutation<
      FormRowsSnapshotResponse,
      { formId: string; body: RowBatchPatchRequest }
    >({
      invalidatesTags: (_res, _err, arg) => [
        'MasterFormList',
        { type: 'MasterForm', id: arg.formId },
        { type: 'MasterFormVersions', id: arg.formId },
        { type: 'MasterFormRows', id: arg.formId },
      ],
      queryFn: async ({ formId, body }) => {
        try {
          const response = await client.masterForms
            .formId(formId)
            .rows.patch({ body }, { silent: true });
          return { data: response.data };
        } catch (error) {
          return {
            error: toLocalApiError(
              error,
              'Не удалось сохранить изменения строк.'
            ),
          };
        }
      },
    }),

    previewMasterFormExcel: build.mutation<
      ExcelPreviewResponse,
      PreviewMasterFormExcelArg
    >({
      queryFn: async arg => {
        try {
          const formData = new FormData();
          formData.append('file', arg.file);
          formData.append('import_mode', arg.importMode ?? 'replace');
          if (arg.sheetName != null && arg.sheetName !== '') {
            formData.append('sheet_name', arg.sheetName);
          }
          formData.append('header_row', String(arg.headerRow ?? 0));
          if (arg.columnMapping != null) {
            formData.append(
              'column_mapping_json',
              JSON.stringify(arg.columnMapping)
            );
          }
          if (arg.targetVersionNumber != null) {
            formData.append(
              'target_version_number',
              String(arg.targetVersionNumber)
            );
          }
          const response = await client.post<
            ExcelPreviewResponse,
            unknown,
            true
          >({
            url: `/master-forms/${encodeURIComponent(arg.formId)}/excel/preview`,
            body: formData,
            throwOnError: true,
            silent: true,
          });
          return { data: response.data };
        } catch (error) {
          return {
            error: toLocalApiError(
              error,
              'Не удалось разобрать Excel-файл для предпросмотра.'
            ),
          };
        }
      },
    }),

    commitMasterFormExcel: build.mutation<
      FormRowsSnapshotResponse,
      { formId: string; body: ExcelCommitRequest }
    >({
      invalidatesTags: (_res, _err, arg) => [
        'MasterFormList',
        { type: 'MasterForm', id: arg.formId },
        { type: 'MasterFormVersions', id: arg.formId },
        { type: 'MasterFormRows', id: arg.formId },
      ],
      queryFn: async ({ formId, body }) => {
        try {
          const response = await client.masterForms
            .formId(formId)
            .excel.commit.post({ body }, { silent: true });
          return { data: response.data };
        } catch (error) {
          return {
            error: toLocalApiError(
              error,
              'Не удалось импортировать строки из Excel.'
            ),
          };
        }
      },
    }),
  }),
});

export const {
  useListMasterFormsQuery,
  useGetMasterFormQuery,
  useListMasterFormVersionsQuery,
  useGetMasterFormRowsQuery,
  useCreateMasterFormMutation,
  useCreateMasterFormFromExcelMutation,
  useInferMasterFormExcelMutation,
  useUpdateMasterFormMetaMutation,
  useDeleteMasterFormMutation,
  useSaveMasterFormSchemaMutation,
  useUpdateMasterFormVersionTagMutation,
  useRestoreMasterFormVersionMutation,
  usePublishMasterFormDraftMutation,
  useDiscardMasterFormDraftMutation,
  usePatchMasterFormRowsMutation,
  usePreviewMasterFormExcelMutation,
  useCommitMasterFormExcelMutation,
} = masterFormsApi;
