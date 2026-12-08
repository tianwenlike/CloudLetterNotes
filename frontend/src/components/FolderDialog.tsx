import { useEffect, useRef, useState } from 'react';
import { errorMessage } from '../api';
import { Modal } from './Modal';

interface FolderDialogProps {
  title: string;
  subtitle?: string;
  initialName?: string;
  confirmText: string;
  onSubmit: (name: string) => Promise<void>;
  onClose: () => void;
}

export function FolderDialog({
  title,
  subtitle,
  initialName = '',
  confirmText,
  onSubmit,
  onClose,
}: FolderDialogProps) {
  const [name, setName] = useState(initialName);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
    inputRef.current?.select();
  }, []);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    const value = name.trim();
    if (!value) {
      setError('请输入文件夹名称');
      return;
    }
    setBusy(true);
    setError('');
    try {
      await onSubmit(value);
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  };

  return (
    <Modal title={title} subtitle={subtitle} onClose={onClose}>
      <form className="dialog-form" onSubmit={submit}>
        <label className="field-label" htmlFor="folder-name">
          文件夹名称
        </label>
        <input
          id="folder-name"
          ref={inputRef}
          className="text-input"
          value={name}
          maxLength={80}
          placeholder="例如：项目资料"
          onChange={(event) => {
            setName(event.target.value);
            if (error) setError('');
          }}
        />
        {error && <p className="form-error">{error}</p>}
        <div className="modal-actions">
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            取消
          </button>
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {busy ? '处理中…' : confirmText}
          </button>
        </div>
      </form>
    </Modal>
  );
}
