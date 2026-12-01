import React, { useEffect, useRef } from 'react';
import { Stethoscope, User, HelpCircle, Loader2, HeartPulse, ShieldAlert } from 'lucide-react';

export default function ChatWindow({ messages, isLoading, activePatient, vitalSigns }) {
  const scrollEndRef = useRef(null);

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isLoading]);

  return (
    <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
      
      {/* Banner Pasien & Tensi Terkini */}
      {activePatient && (
        <div className="bg-gradient-to-r from-indigo-50 to-blue-50 border border-indigo-200/90 rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs text-indigo-950 shadow-2xs mb-2">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-indigo-600 text-white flex items-center justify-center font-black text-xs shadow-xs">
              {activePatient.name?.[0] || 'P'}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-bold text-sm text-slate-800">{activePatient.name}</span>
                <span className="font-mono text-[10px] bg-indigo-100 text-indigo-800 px-2 py-0.5 rounded-md font-bold border border-indigo-200">
                  {activePatient.no_rm}
                </span>
              </div>
              <span className="text-[11px] text-slate-600">
                {activePatient.gender === 'P' ? 'Wanita' : 'Pria'}, {activePatient.age} th • Profesi: <strong className="text-slate-800">{activePatient.occupation || 'Umum'}</strong>
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {vitalSigns?.systolic && vitalSigns?.diastolic && (
              <div className="text-right bg-white px-3 py-1.5 rounded-xl border border-rose-200 shadow-2xs">
                <span className="text-[9px] text-slate-500 uppercase font-bold block leading-none mb-0.5">Tensi Masuk</span>
                <span className="text-xs font-black text-rose-700 font-mono">
                  {vitalSigns.systolic}/{vitalSigns.diastolic} <span className="text-[10px] font-normal text-slate-500">mmHg</span>
                </span>
              </div>
            )}
          </div>
        </div>
      )}

      {messages.map((msg, index) => {
        const isAi = msg.role === 'assistant';

        return (
          <div
            key={index}
            className={`flex items-start gap-3 max-w-3xl ${
              isAi ? 'mr-auto' : 'ml-auto flex-row-reverse'
            }`}
          >
            {/* Avatar */}
            <div
              className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 text-white shadow-xs ${
                isAi ? 'bg-blue-600 shadow-blue-200' : 'bg-slate-700 shadow-slate-200'
              }`}
            >
              {isAi ? <Stethoscope className="w-5 h-5" /> : <User className="w-5 h-5" />}
            </div>

            {/* Bubble */}
            <div
              className={`rounded-2xl px-4 py-3 text-sm leading-relaxed shadow-xs ${
                isAi
                  ? 'bg-white border border-slate-200/80 text-slate-800 rounded-tl-sm'
                  : 'bg-blue-600 text-white rounded-tr-sm'
              }`}
            >
              {/* Sender Name */}
              <div
                className={`text-[11px] font-semibold mb-1 ${
                  isAi ? 'text-blue-600' : 'text-blue-100'
                }`}
              >
                {isAi ? 'Dokter AI (Co-Pilot)' : (activePatient?.name || 'Terapis / Dokter')}
              </div>

              {/* Message Content */}
              <div className="whitespace-pre-wrap">{msg.content}</div>

              {/* Optional Rationale Callout on the latest AI message */}
              {isAi && msg.rationale && (
                <div className="mt-2.5 pt-2 border-t border-slate-100 text-xs text-slate-500 flex items-start gap-1.5 bg-blue-50/50 p-2 rounded-lg">
                  <HelpCircle className="w-3.5 h-3.5 text-blue-500 shrink-0 mt-0.5" />
                  <span className="italic">
                    <strong>Catatan Klinis:</strong> {msg.rationale}
                  </span>
                </div>
              )}
            </div>
          </div>
        );
      })}

      {/* Typing Indicator */}
      {isLoading && (
        <div className="flex items-start gap-3 max-w-3xl mr-auto">
          <div className="w-9 h-9 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0 shadow-xs">
            <Stethoscope className="w-5 h-5" />
          </div>
          <div className="bg-white border border-slate-200/80 rounded-2xl rounded-tl-sm px-4 py-3 shadow-xs flex items-center gap-2 text-xs text-slate-500">
            <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
            <span>Dokter AI sedang menganalisis & merumuskan pertanyaan berikutnya...</span>
          </div>
        </div>
      )}

      <div ref={scrollEndRef} />
    </div>
  );
}
