export function describeVersionError(error: unknown, fallback: string) {
  if (typeof error !== 'object' || error === null) return fallback;

  if (
    ('name' in error && error.name === 'MASTER_FORM_DUPLICATE_TAG') ||
    ('code' in error && error.code === 'MASTER_FORMS_006')
  ) {
    return 'Этот тег уже используется в другой версии.';
  }
  return 'message' in error && typeof error.message === 'string'
    ? error.message
    : fallback;
}
