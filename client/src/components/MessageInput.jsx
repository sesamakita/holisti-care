import React, { useState, useRef, useEffect } from 'react';
import { Send, CornerDownLeft } from 'lucide-react';

export default function MessageInput({ onSendMessage, disabled, hasSession = true }) {
  const [text, setText] = useState('');
  const textareaRef = useRef(null);

  useEffect(() => {
    if (!disabled) {
      textareaRef.current?.focus();
    }
  }, [disabled]);

  const handleSubmit = (e) => {
    if (e) e.preventDefault();
    if (!text.trim() || disabled) return;

    onSendMessage(text.trim());
    setText('');
  };

  const handleKeyDown = (e) => {
    // Tekan Enter untuk mengirim, Shift+Enter untuk baris baru
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  return (
    <div className="p-4 bg-white border-t border-slate-200">
      <form onSubmit={handleSubmit} className="max-w-4xl mx-auto">
        <div className="relative rounded-none border border-slate-300 focus-within:border-blue-500 focus-within:ring-2 focus-within:ring-blue-100 bg-slate-50 transition-all shadow-xs">
          <textarea
            ref={textareaRef}
            rows={2}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={handleKeyDown}
            disabled={disabled}
            placeholder={
              !hasSession
                ? 'Sesi belum aktif — klik Sesi Baru atau periksa saldo Kredit AI Anda.'
                : disabled
                  ? 'Sedang memproses evaluasi klinis...'
                  : 'Ketik jawaban atau keluhan pasien di sini... (Tekan Enter untuk kirim)'
            }
            className="w-full bg-transparent px-4 py-3 text-sm text-slate-800 placeholder-slate-400 focus:outline-none resize-none disabled:opacity-50"
          />

          <div className="flex items-center justify-between px-3 sm:px-4 pb-2.5 pt-1 border-t border-slate-200/50 gap-2">
            <div className="hidden sm:flex text-[11px] text-slate-400 items-center gap-1">
              <span>Tekan</span>
              <kbd className="px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 bg-slate-200 rounded border border-slate-300">
                Enter ↵
              </kbd>
              <span>untuk kirim langsung</span>
            </div>

            <button
              type="submit"
              disabled={disabled || !text.trim()}
              className="flex items-center gap-1.5 px-3.5 py-1.5 bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white rounded-none text-xs font-semibold shadow-xs transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <span>Kirim</span>
              <Send className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
