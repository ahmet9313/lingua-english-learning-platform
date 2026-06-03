import { AlertTriangle } from 'lucide-react';
import Modal from './Modal';
import Button from './Button';
import { useI18n } from '../../i18n';

// "Emin misin?" confirmation. Used for all destructive deletes.
export default function ConfirmDialog({ open, onClose, onConfirm, title, message, danger = true }) {
  const { t } = useI18n();
  return (
    <Modal open={open} onClose={onClose} maxWidth="max-w-sm">
      <div className="text-center">
        <div className="mx-auto w-12 h-12 rounded-full bg-red-100 dark:bg-red-900/40 flex items-center justify-center mb-4">
          <AlertTriangle className="w-6 h-6 text-red-600 dark:text-red-400" />
        </div>
        <h3 className="font-bold text-lg text-slate-900 dark:text-white mb-1">{title || t('common.areYouSure')}</h3>
        {message && <p className="text-sm text-slate-500 dark:text-slate-400 mb-5">{message}</p>}
        <div className="flex gap-2 justify-center">
          <Button variant="secondary" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button
            variant={danger ? 'danger' : 'primary'}
            onClick={() => {
              onConfirm();
              onClose();
            }}
          >
            {t('common.confirm')}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
