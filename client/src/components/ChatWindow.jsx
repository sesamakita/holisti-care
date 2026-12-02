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
        <div className="bg-gradient-to-r from-indigo-50 to-blue-50 border border-indigo-200/90 rounded-none p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs text-indigo-950 shadow-2xs mb-2">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-none bg-indigo-600 text-white flex items-center justify-center font-black text-xs shadow-xs">
              {activePatient.name?.[0] || 'P'}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-bold text-sm text-slate-800">{activePatient.name}</span>
                <span className="font-mono text-[10px] bg-indigo-100 text-indigo-800 px-2 py-0.5 rounded-none font-bold border border-indigo-200">
                  {activePatient.no_rm}
                </span>
              </div>
              <span className="text-[11px] text-slate-600">
                {activePatient.gender === 'P' ? 'Wanita' : activePatient.gender === 'L' ? 'Pria' : 'Pasien'}{activePatient.age ? `, ${activePatient.age} th` : ''} • Profesi: <strong className="text-slate-800">{activePatient.occupation || 'Umum'}</strong>
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {vitalSigns?.systolic && vitalSigns?.diastolic && (
              <div className="text-right bg-white px-3 py-1.5 rounded-none border border-rose-200 shadow-2xs">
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
              className={`w-9 h-9 rounded-none flex items-center justify-center shrink-0 text-white border ${
                isAi ? 'bg-emerald-700 border-emerald-900' : 'bg-slate-900 border-slate-900'
              }`}
            >
              {isAi ? <Stethoscope className="w-4 h-4" /> : <User className="w-4 h-4" />}
            </div>

            {/* Bubble */}
            <div
              className={`rounded-none px-4 py-3 text-sm leading-relaxed ${
                isAi
                  ? 'bg-white border border-slate-300 text-slate-800'
                  : 'bg-slate-900 border border-slate-900 text-white'
              }`}
            >
              {/* Sender Name */}
              <div
                className={`text-[10px] font-bold uppercase tracking-wider mb-1 ${
                  isAi ? 'text-emerald-700' : 'text-emerald-300'
                }`}
              >
                {isAi ? 'HolistiCare AI (Co-Pilot)' : (activePatient?.name || 'Nakes / Terapis')}
              </div>

              {/* Message Content */}
              <div className="whitespace-pre-wrap">{msg.content}</div>

              {/* Optional Rationale Callout on the latest AI message */}
              {isAi && msg.rationale && (
                <div className="mt-2.5 pt-2 border-t border-slate-200 text-xs text-slate-600 flex items-start gap-1.5 bg-emerald-50/50 p-2.5 border border-emerald-200">
                  <HelpCircle className="w-3.5 h-3.5 text-emerald-700 shrink-0 mt-0.5" />
                  <span>
                    <strong className="uppercase tracking-wider text-[10px] text-emerald-800 mr-1">Catatan Klinis:</strong>
                    {msg.rationale}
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
          <div className="w-9 h-9 rounded-none bg-emerald-700 border border-emerald-900 text-white flex items-center justify-center shrink-0">
            <Stethoscope className="w-4 h-4" />
          </div>
          <div className="bg-white border border-slate-300 rounded-none px-4 py-3 flex items-center gap-2 text-xs text-slate-600 font-medium">
            <Loader2 className="w-4 h-4 animate-spin text-emerald-700" />
            <span>HolistiCare AI sedang menganalisis & merumuskan pertanyaan berikutnya...</span>
          </div>
        </div>
      )}

      <div ref={scrollEndRef} />
    </div>
  );
}
