import { useConfirmDraftLeave } from '@/shared/lib/useConfirmDraftLeave';

export function useConfirmDataLeave(dirty: boolean) {
  useConfirmDraftLeave(
    dirty,
    'В таблице есть несохранённые изменения. Уйти и потерять их?'
  );
}
