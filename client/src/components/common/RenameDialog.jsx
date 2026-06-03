import { useState, useEffect } from 'react';
import Modal from './Modal';
import Button from './Button';
import { useI18n } from '../../i18n';

// Küçük yeniden adlandırma diyaloğu (manga serisi / novel başlığı için).
export default function RenameDialog({ open, initialValue = '', onClose, onSave }) {
  const { t } = useI18n();
  const [value, setValue] = useState(initialValue);

  useEffect(() => {
    if (open) setValue(initialValue);
  }, [open, initialValue]);

  const save = () => {
    const v = value.trim();
    if (v) onSave(v);
    onClose();
  };

  return (
    <Modal open={open} onClose={onClose} title={t('common.rename')} maxWidth="max-w-sm">
      <input
        autoFocus
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && save()}
        className="w-full px-3 py-2.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 outline-none focus:ring-2 focus:ring-indigo-500"
        placeholder={t('common.rename')}
      />
      <div className="flex gap-2 justify-end mt-4">
        <Button variant="secondary" onClick={onClose}>
          {t('common.cancel')}
        </Button>
        <Button onClick={save} disabled={!value.trim()}>
          {t('common.save')}
        </Button>
      </div>
    </Modal>
  );
}
