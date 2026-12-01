import React, { useState } from 'react';
import { X, Key, Globe, Cpu, Check, Eye, EyeOff, ShieldCheck } from 'lucide-react';
import { getSavedConfig, saveConfig } from '../services/api';

const PRESETS = [
  {
    name: 'Google Gemini (Rekomendasi Medis)',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai/',
    model: 'gemini-2.5-flash',
    hint: 'Gunakan API Key dari Google AI Studio (aistudio.google.com)'
  },
  {
    name: 'OpenAI (GPT-4o / mini)',
    baseUrl: 'https://api.openai.com/v1',
    model: 'gpt-4o-mini',
    hint: 'Gunakan API Key dari OpenAI Platform (platform.openai.com)'
  },
  {
    name: 'OpenRouter (Claude 3.5 Sonnet / Multi-LLM)',
    baseUrl: 'https://openrouter.ai/api/v1',
    model: 'anthropic/claude-3.5-sonnet',
    hint: 'Gunakan API Key dari openrouter.ai'
  },
  {
    name: 'Groq (Llama 3.3 70B - Super Cepat)',
    baseUrl: 'https://api.groq.com/openai/v1',
    model: 'llama-3.3-70b-versatile',
    hint: 'Gunakan API Key dari console.groq.com'
  }
];

export default function SettingsModal({ isOpen, onClose }) {
  const current = getSavedConfig();
  const [baseUrl, setBaseUrl] = useState(current.providerBaseUrl || '');
  const [apiKey, setApiKey] = useState(current.apiKey || '');
  const [model, setModel] = useState(current.model || '');
  const [showKey, setShowKey] = useState(false);
  const [savedSuccess, setSavedSuccess] = useState(false);

  if (!isOpen) return null;

  const handleApplyPreset = (preset) => {
    setBaseUrl(preset.baseUrl);
    setModel(preset.model);
  };

  const handleSave = (e) => {
    e.preventDefault();
    saveConfig({
      providerBaseUrl: baseUrl.trim(),
      apiKey: apiKey.trim(),
      model: model.trim()
    });
    setSavedSuccess(true);
    setTimeout(() => {
      setSavedSuccess(false);
      onClose();
    }, 800);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
      <div className="bg-white rounded-none shadow-xl w-full max-w-lg overflow-hidden border border-slate-200 animate-in fade-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 bg-slate-50/70">
          <div className="flex items-center gap-2">
            <Key className="w-5 h-5 text-blue-600" />
            <h2 className="text-base font-semibold text-slate-800">Pengaturan Penyedia AI</h2>
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 p-1 rounded-none hover:bg-slate-200/60 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSave} className="p-6 space-y-4">
          {/* Preset Buttons */}
          <div>
            <label className="block text-xs font-semibold text-slate-600 uppercase tracking-wider mb-2">
              Pilih Preset Cepat:
            </label>
            <div className="grid grid-cols-2 gap-2">
              {PRESETS.map((p, idx) => (
                <button
                  type="button"
                  key={idx}
                  onClick={() => handleApplyPreset(p)}
                  className="text-left text-xs p-2 rounded-none border border-slate-200 hover:border-blue-400 hover:bg-blue-50/50 transition-all cursor-pointer"
                >
                  <div className="font-medium text-slate-800 truncate">{p.name}</div>
                  <div className="text-[11px] text-slate-500 font-mono truncate">{p.model}</div>
                </button>
              ))}
            </div>
          </div>

          <div className="border-t border-slate-100 pt-3"></div>

          {/* Base URL */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1 flex items-center gap-1.5">
              <Globe className="w-3.5 h-3.5 text-slate-500" />
              Base URL (OpenAI-Compatible Endpoint)
            </label>
            <input
              type="text"
              value={baseUrl}
              onChange={(e) => setBaseUrl(e.target.value)}
              placeholder="https://generativelanguage.googleapis.com/v1beta/openai/"
              required
              className="w-full text-xs font-mono px-3 py-2 border border-slate-300 rounded-none focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 bg-slate-50"
            />
          </div>

          {/* Model Name */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1 flex items-center gap-1.5">
              <Cpu className="w-3.5 h-3.5 text-slate-500" />
              Nama Model
            </label>
            <input
              type="text"
              value={model}
              onChange={(e) => setModel(e.target.value)}
              placeholder="gemini-2.5-flash atau gpt-4o-mini"
              required
              className="w-full text-xs font-mono px-3 py-2 border border-slate-300 rounded-none focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 bg-slate-50"
            />
          </div>

          {/* API Key */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1 flex items-center gap-1.5">
              <Key className="w-3.5 h-3.5 text-slate-500" />
              API Key Anda
            </label>
            <div className="relative">
              <input
                type={showKey ? 'text' : 'password'}
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder="Masukkan API key Anda di sini..."
                className="w-full text-xs font-mono px-3 py-2 pr-9 border border-slate-300 rounded-none focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 bg-slate-50"
              />
              <button
                type="button"
                onClick={() => setShowKey(!showKey)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              >
                {showKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            <div className="flex items-center gap-1.5 mt-1.5 text-[11px] text-slate-500">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
              <span>API Key disimpan aman di browser lokal Anda (localStorage).</span>
            </div>
          </div>

          {/* Actions */}
          <div className="flex items-center justify-end gap-2 pt-4 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-none transition-colors cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              className="flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-none transition-colors cursor-pointer shadow-sm shadow-blue-200"
            >
              {savedSuccess ? (
                <>
                  <Check className="w-3.5 h-3.5" />
                  <span>Tersimpan!</span>
                </>
              ) : (
                <span>Simpan Pengaturan</span>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
