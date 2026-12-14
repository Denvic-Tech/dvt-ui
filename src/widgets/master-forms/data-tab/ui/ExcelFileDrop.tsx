import { useRef, useState } from 'react';
import { Box, Stack, Typography } from '@mui/material';
import { FileSpreadsheet, Upload } from 'lucide-react';

import { Button } from '@/shared/ui/primitives';

interface Props {
  file: File | null;
  onFile: (file: File) => void;
}

export function ExcelFileDrop({ file, onFile }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const [error, setError] = useState('');
  const choose = (files: FileList | null) => {
    const selected = files?.[0];
    if (!selected) return;
    if (files.length !== 1 || !/\.xlsx$/i.test(selected.name)) {
      setError('Выберите один файл Excel с расширением .xlsx.');
      return;
    }
    setError('');
    onFile(selected);
  };
  return (
    <Stack gap={0.5}>
      <Stack
        direction='row'
        sx={{
          gap: 1.5,
          alignItems: 'center',
          p: 1.5,
          minWidth: 0,
          border: '1px dashed',
          borderRadius: 1,
          bgcolor: over ? 'action.selected' : 'action.hover',
          borderColor: over ? 'primary.main' : 'divider',
        }}
        onDragOver={event => {
          event.preventDefault();
          setOver(true);
        }}
        onDragLeave={event => {
          if (
            !(event.relatedTarget instanceof Node) ||
            !event.currentTarget.contains(event.relatedTarget)
          )
            setOver(false);
        }}
        onDrop={event => {
          event.preventDefault();
          setOver(false);
          choose(event.dataTransfer.files);
        }}
      >
        <input
          ref={input}
          type='file'
          accept='.xlsx'
          hidden
          aria-label='Файл Excel'
          onChange={event => {
            choose(event.currentTarget.files);
            event.currentTarget.value = '';
          }}
        />
        <Box color='primary.main' sx={{ display: 'flex' }}>
          <FileSpreadsheet size={24} />
        </Box>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography
            variant='body2'
            fontWeight={600}
            noWrap
            title={file?.name ?? ''}
          >
            {file?.name ?? 'Перетащите файл Excel сюда'}
          </Typography>
          <Typography variant='caption' color='text.secondary'>
            {file
              ? Math.max(1, Math.round(file.size / 1024)).toLocaleString(
                  'ru-RU'
                ) + ' КБ'
              : 'Поддерживается формат .xlsx'}
          </Typography>
        </Box>
        <Button
          size='sm'
          variant='outline'
          startIcon={<Upload size={14} />}
          onClick={() => input.current?.click()}
        >
          {file ? 'Выбрать другой' : 'Выбрать файл'}
        </Button>
      </Stack>
      {error && (
        <Typography role='alert' variant='caption' color='error.main'>
          {error}
        </Typography>
      )}
    </Stack>
  );
}
