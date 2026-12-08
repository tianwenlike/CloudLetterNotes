import { useState } from 'react';
import { normalizeUrl } from '../utils';
import { Modal } from './Modal';

interface LinkDialogProps {
  initialUrl: string;
  hasSelection: boolean;
  onApply: (url: string) => void;
  onClose: () => void;
}

export function LinkDialog({ initialUrl, hasSelection, onApply, onClose }: LinkDialogProps) {
  const [url, setUrl] = useState(initialUrl);
  const [error, setError] = useState('');

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const value = url.trim();
    if (!value) {
      onApply('');
      return;
    }
    const normalized = normalizeUrl(value);
    if (!normalized) {
      setError('请输入有效链接，例如 https://example.com');
      return;
    }
    onApply(normalized);
  };

  return (
    <Modal
      title={initialUrl ? '编辑链接' : '添加链接'}
      subtitle={
        initialUrl
          ? '留空并确定可移除当前链接'
          : hasSelection
            ? '链接会应用到当前选中的文字'
            : '未选中文字时，将插入链接地址作为文本'
      }
      onClose={onClose}
    >
      <form className="dialog-form" onSubmit={submit}>
        <label className="field-label" htmlFor="link-url">
          链接地址
        </label>
        <input
          id="link-url"
          className="text-input"
          value={url}
          autoFocus
          placeholder="https://example.com"
          onChange={(event) => {
            setUrl(event.target.value);
            if (error) setError('');
          }}
        />
        {error && <p className="form-error">{error}</p>}
        <div className="modal-actions">
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            取消
          </button>
          <button type="submit" className="btn btn-primary">
            确定
          </button>
        </div>
      </form>
    </Modal>
  );
}
