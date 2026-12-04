import React, { createContext, useContext, useState, useCallback, useEffect, useRef } from 'react';
import { AlertTriangle, AlertCircle, CheckCircle2, Info, X } from 'lucide-react';

const UiDialogContext = createContext(null);

export function useUiDialog() {
  const ctx = useContext(UiDialogContext);
  if (!ctx) {
    throw new Error('useUiDialog harus digunakan di dalam UiDialogProvider.');
  }
  return ctx;
}

export function UiDialogProvider({ children }) {
  const [dialog, setDialog] = useState(null);
  const [promptValue, setPromptValue] = useState('');
  const [promptError, setPromptError] = useState('');
  const inputRef = useRef(null);
  const confirmBtnRef = useRef(null);

  const closeWithResult = useCallback((result) => {
    setDialog((current) => {
      if (current?.resolve) {
        current.resolve(result);
      }
      return null;
    });
    setPromptValue('');
    setPromptError('');
  }, []);

  useEffect(() => {
    if (!dialog) return undefined;
    const focusTimer = setTimeout(() => {
      if (dialog.kind === 'prompt') {
        inputRef.current?.focus();
      } else {
        confirmBtnRef.current?.focus();
      }
    }, 10);

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        closeWithResult(dialog.kind === 'confirm' ? false : dialog.kind === 'prompt' ? null : undefined);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      clearTimeout(focusTimer);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [dialog, closeWithResult]);

  const uiAlert = useCallback((input) => {
    const opts = typeof input === 'string' ? { message: input } : (input || {});
    return new Promise((resolve) => {
      setDialog({
        kind: 'alert',
        variant: opts.variant || 'error',
        title:
          opts.title ||
          (opts.variant === 'success'
            ? 'Informasi Berhasil'
            : opts.variant === 'info'
              ? 'Pemberitahuan'
              : 'Perhatian'),
        message: opts.message || 'Terjadi kesalahan.',
        confirmText: opts.confirmText || 'Mengerti',
        resolve
      });
    });
  }, []);

  const uiConfirm = useCallback((input) => {
    const opts = typeof input === 'string' ? { message: input } : (input || {});
    return new Promise((resolve) => {
      setDialog({
        kind: 'confirm',
        danger: opts.danger !== undefined ? Boolean(opts.danger) : true,
        title: opts.title || 'Konfirmasi Tindakan',
        message: opts.message || 'Apakah Anda yakin ingin melanjutkan tindakan ini?',
        confirmText: opts.confirmText || 'Ya, Lanjutkan',
        cancelText: opts.cancelText || 'Batal',
        resolve
      });
    });
  }, []);

  const uiPrompt = useCallback((input) => {
    const opts = typeof input === 'string' ? { message: input } : (input || {});
    setPromptValue(opts.defaultValue || '');
    setPromptError('');
    return new Promise((resolve) => {
      setDialog({
        kind: 'prompt',
        danger: Boolean(opts.danger),
        title: opts.title || 'Masukkan Keterangan',
        message: opts.message || '',
        label: opts.label || 'Keterangan / Catatan',
        placeholder: opts.placeholder || 'Tulis keterangan di sini...',
        required: opts.required !== undefined ? Boolean(opts.required) : true,
        confirmText: opts.confirmText || 'Simpan & Lanjutkan',
        cancelText: opts.cancelText || 'Batal',
        resolve
      });
    });
  }, []);

  const handlePromptSubmit = (e) => {
    e.preventDefault();
    if (!dialog) return;
    const trimmed = promptValue.trim();
    if (dialog.required && !trimmed) {
      setPromptError('Keterangan wajib diisi terlebih dahulu.');
      inputRef.current?.focus();
      return;
    }
    closeWithResult(trimmed);
  };

  return (
    <UiDialogContext.Provider value={{ uiAlert, uiConfirm, uiPrompt }}>
      {children}

      {dialog && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/75 backdrop-blur-[1px] p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white w-full max-w-md border border-slate-900 shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-300 bg-slate-50 gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                {dialog.kind === 'alert' && dialog.variant === 'success' ? (
                  <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0" />
                ) : dialog.kind === 'alert' && dialog.variant === 'info' ? (
                  <Info className="w-5 h-5 text-sky-700 shrink-0" />
                ) : dialog.kind === 'confirm' || dialog.danger ? (
                  <AlertTriangle className="w-5 h-5 text-rose-700 shrink-0" />
                ) : (
                  <AlertCircle className="w-5 h-5 text-amber-700 shrink-0" />
                )}
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-900 truncate">
                  {dialog.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() =>
                  closeWithResult(dialog.kind === 'confirm' ? false : dialog.kind === 'prompt' ? null : undefined)
                }
                className="w-8 h-8 flex items-center justify-center border border-slate-300 bg-white text-slate-600 hover:bg-slate-900 hover:text-white cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {dialog.kind === 'prompt' ? (
              <form onSubmit={handlePromptSubmit} className="p-5 space-y-3.5">
                {dialog.message && (
                  <p className="text-xs text-slate-700 leading-relaxed">{dialog.message}</p>
                )}
                <div>
                  <label className="block swiss-label mb-1">
                    {dialog.label} {dialog.required ? '*' : ''}
                  </label>
                  <textarea
                    ref={inputRef}
                    rows={3}
                    value={promptValue}
                    onChange={(e) => {
                      setPromptValue(e.target.value);
                      if (promptError) setPromptError('');
                    }}
                    placeholder={dialog.placeholder}
                    className="w-full px-3 py-2 text-sm border border-slate-300 bg-white focus:outline-none focus:border-slate-900"
                  />
                  {promptError && (
                    <p className="text-[11px] font-semibold text-rose-700 mt-1">{promptError}</p>
                  )}
                </div>
                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => closeWithResult(null)}
                    className="px-4 py-2.5 bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 text-xs font-bold uppercase tracking-wider cursor-pointer min-h-[40px]"
                  >
                    {dialog.cancelText}
                  </button>
                  <button
                    type="submit"
                    className={`px-4 py-2.5 text-white text-xs font-bold uppercase tracking-wider cursor-pointer min-h-[40px] ${
                      dialog.danger ? 'bg-rose-700 hover:bg-rose-800' : 'bg-slate-900 hover:bg-emerald-700'
                    }`}
                  >
                    {dialog.confirmText}
                  </button>
                </div>
              </form>
            ) : (
              <div className="p-5 space-y-4">
                <p className="text-xs sm:text-sm text-slate-700 leading-relaxed whitespace-pre-wrap">
                  {dialog.message}
                </p>
                <div className="flex items-center justify-end gap-2 pt-1">
                  {dialog.kind === 'confirm' && (
                    <button
                      type="button"
                      onClick={() => closeWithResult(false)}
                      className="px-4 py-2.5 bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 text-xs font-bold uppercase tracking-wider cursor-pointer min-h-[40px]"
                    >
                      {dialog.cancelText}
                    </button>
                  )}
                  <button
                    ref={confirmBtnRef}
                    type="button"
                    onClick={() => closeWithResult(dialog.kind === 'confirm' ? true : undefined)}
                    className={`px-4 py-2.5 text-white text-xs font-bold uppercase tracking-wider cursor-pointer min-h-[40px] ${
                      dialog.kind === 'confirm' && dialog.danger
                        ? 'bg-rose-700 hover:bg-rose-800'
                        : dialog.kind === 'alert' && dialog.variant === 'success'
                          ? 'bg-emerald-700 hover:bg-emerald-800'
                          : 'bg-slate-900 hover:bg-emerald-700'
                    }`}
                  >
                    {dialog.confirmText}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </UiDialogContext.Provider>
  );
}
