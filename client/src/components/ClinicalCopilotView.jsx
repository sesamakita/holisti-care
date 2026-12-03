import React, { useState, useEffect, useCallback, useRef } from 'react';
import ChatWindow from './ChatWindow';
import MessageInput from './MessageInput';
import LiveSummaryPanel from './LiveSummaryPanel';
import SoapModal from './SoapModal';
import HistoryModal from './HistoryModal';
import TriageModal from './TriageModal';
import PatientsManagementModal from './PatientsManagementModal';
import {
  apiStartSession,
  apiSendMessage,
  apiConcludeSession,
  apiGetSessionDetail,
  apiLockSession,
  apiAddSessionAddendum
} from '../services/api';
import {
  AlertCircle,
  MessageSquare,
  Activity,
  Stethoscope,
  Users,
  History,
  RotateCcw,
  Coins
} from 'lucide-react';

function UrgencyBadge({ urgencyLevel }) {
  if (urgencyLevel === 'emergency') {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider bg-rose-100 text-rose-800 border border-rose-400 animate-pulse">
        <span className="w-2 h-2 bg-rose-600"></span>
        Tanda Bahaya (IGD)
      </span>
    );
  }
  if (urgencyLevel === 'urgent') {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider bg-amber-100 text-amber-800 border border-amber-400">
        <span className="w-2 h-2 bg-amber-600"></span>
        Perhatian Khusus
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider bg-emerald-50 text-emerald-800 border border-emerald-300">
      <span className="w-2 h-2 bg-emerald-600"></span>
      Anamnesis Rutin
    </span>
  );
}

export default function ClinicalCopilotView({
  pendingBooking,
  onClearPendingBooking,
  onCompleteBookingAndInvoice,
  initialCredits = null,
  onGoToCredits,
  onCreditsChanged
}) {
  const [sessionId, setSessionId] = useState(null);
  const [activeBookingId, setActiveBookingId] = useState(null);
  const [sessionTurn, setSessionTurn] = useState(1);
  const [urgencyLevel, setUrgencyLevel] = useState('routine');
  const [isConcluded, setIsConcluded] = useState(false);
  const [isLocked, setIsLocked] = useState(false);
  const [lockedAt, setLockedAt] = useState(null);
  const [lockedBy, setLockedBy] = useState(null);
  const [addendums, setAddendums] = useState([]);
  const [messages, setMessages] = useState([]);
  const [liveAnalysis, setLiveAnalysis] = useState({
    identifiedSymptoms: [],
    redFlagDetected: false,
    redFlagDetails: null,
    confidenceScore: 10,
    currentHypotheses: []
  });

  const [activePatient, setActivePatient] = useState(null);
  const [vitalSigns, setVitalSigns] = useState(null);

  const [isLoading, setIsLoading] = useState(false);
  const [loadingConclude, setLoadingConclude] = useState(false);
  const [errorMessage, setErrorMessage] = useState(null);

  const [isSoapOpen, setIsSoapOpen] = useState(false);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [isTriageOpen, setIsTriageOpen] = useState(false);
  const [preselectedPatientForTriage, setPreselectedPatientForTriage] = useState(null);
  const [isPatientsOpen, setIsPatientsOpen] = useState(false);
  const [soapReport, setSoapReport] = useState(null);
  const [therapyMode, setTherapyMode] = useState('adaptive'); // 'adaptive' | 'integrative'
  const [aiCredits, setAiCredits] = useState(initialCredits);
  const didAutoInitRef = useRef(false);

  // Mobile/Tablet view switcher: 'chat' | 'panel'
  const [mobilePane, setMobilePane] = useState('chat');

  const syncCreditsBalance = useCallback(
    (nextBalance) => {
      if (nextBalance !== undefined && nextBalance !== null) {
        setAiCredits(nextBalance);
        if (onCreditsChanged) onCreditsChanged(nextBalance);
      }
    },
    [onCreditsChanged]
  );

  const initNewSession = useCallback(async (triageData = {}) => {
    try {
      setErrorMessage(null);
      setIsLoading(true);
      const res = await apiStartSession(triageData);
      syncCreditsBalance(res.ai_credits_remaining);
      setSessionId(res.sessionId);
      setActiveBookingId(triageData.bookingId || res.session?.bookingId || null);
      setSessionTurn(res.turn);
      setActivePatient(res.patient || null);
      setVitalSigns(res.vitalSigns || null);
      setMessages([
        {
          role: 'assistant',
          content: res.greeting,
          rationale: 'Menanyakan keluhan utama (Chief Complaint) dengan mengintegrasikan data registrasi & tensi awal.'
        }
      ]);
      setLiveAnalysis({
        identifiedSymptoms: [],
        redFlagDetected: false,
        redFlagDetails: null,
        confidenceScore: 10,
        currentHypotheses: []
      });
      setUrgencyLevel('routine');
      setIsConcluded(false);
      setIsLocked(false);
      setLockedAt(null);
      setLockedBy(null);
      setAddendums([]);
      setSoapReport(null);
      setIsTriageOpen(false);
    } catch (err) {
      console.error(err);
      setErrorMessage(err.message || 'Gagal memulai sesi. Pastikan server backend sudah berjalan.');
    } finally {
      setIsLoading(false);
    }
  }, [syncCreditsBalance]);

  useEffect(() => {
    if (pendingBooking) {
      didAutoInitRef.current = true;
      initNewSession({
        bookingId: pendingBooking.id,
        patientId: pendingBooking.patient_id || undefined,
        initialComplaint: pendingBooking.chief_complaint || undefined,
        patientData: pendingBooking.patient_id
          ? undefined
          : {
              name: pendingBooking.patient_name,
              phone: pendingBooking.patient_phone,
              address: pendingBooking.patient_address
            }
      });
      if (onClearPendingBooking) onClearPendingBooking();
    } else if (!sessionId && !didAutoInitRef.current) {
      didAutoInitRef.current = true;
      initNewSession();
    }
  }, [pendingBooking, onClearPendingBooking, sessionId, initNewSession]);

  const handleSendMessage = async (text) => {
    if (!sessionId || isLoading) return;

    setErrorMessage(null);
    const updatedMessages = [...messages, { role: 'user', content: text }];
    setMessages(updatedMessages);
    setIsLoading(true);

    try {
      const res = await apiSendMessage(sessionId, text);
      syncCreditsBalance(res.ai_credits_remaining);
      setSessionTurn(res.turn);
      if (res.liveAnalysis) setLiveAnalysis(res.liveAnalysis);
      if (res.urgencyLevel) setUrgencyLevel(res.urgencyLevel);
      if (res.isConcluded) setIsConcluded(true);

      setMessages([
        ...updatedMessages,
        {
          role: 'assistant',
          content: res.nextQuestion,
          rationale: res.questionRationale
        }
      ]);

      if (res.isConcluded && !soapReport) {
        handleConclude();
      }
    } catch (err) {
      console.error(err);
      setErrorMessage(err.message || 'Terjadi kesalahan saat memproses jawaban klinis.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleConclude = async () => {
    if (!sessionId || loadingConclude) return;
    setLoadingConclude(true);
    setErrorMessage(null);

    try {
      const res = await apiConcludeSession(sessionId, therapyMode);
      syncCreditsBalance(res.ai_credits_remaining);
      setSoapReport(res.soapReport);
      setIsLocked(Boolean(res.isLocked));
      setLockedAt(res.lockedAt || null);
      setLockedBy(res.lockedBy || null);
      setAddendums(res.addendums || []);
      setIsSoapOpen(true);
      setIsConcluded(true);
    } catch (err) {
      console.error(err);
      setErrorMessage(err.message || 'Gagal menyusun resume medis SOAP.');
    } finally {
      setLoadingConclude(false);
    }
  };

  const handleLockSession = async () => {
    if (!sessionId) return;
    try {
      const res = await apiLockSession(sessionId);
      setIsLocked(Boolean(res.isLocked));
      setLockedAt(res.lockedAt || null);
      setLockedBy(res.lockedBy || null);
    } catch (err) {
      setErrorMessage(err.message);
      throw err;
    }
  };

  const handleAddAddendum = async (note) => {
    if (!sessionId) return;
    try {
      const res = await apiAddSessionAddendum(sessionId, note);
      setAddendums(res.addendums || []);
    } catch (err) {
      setErrorMessage(err.message);
      throw err;
    }
  };

  const handleCompleteAndInvoice = (report) => {
    setIsSoapOpen(false);
    if (onCompleteBookingAndInvoice && activeBookingId) {
      onCompleteBookingAndInvoice(activeBookingId, report);
    }
  };

  const handleSelectSessionFromHistory = async (targetSessionId) => {
    try {
      setIsLoading(true);
      setErrorMessage(null);
      const session = await apiGetSessionDetail(targetSessionId);
      if (session) {
        setSessionId(session.id || session.sessionId);
        setActiveBookingId(session.booking_id || session.bookingId || null);
        setSessionTurn(session.turn || 1);
        setActivePatient(session.patients || session.patientInfo || null);
        setVitalSigns(session.vital_signs || session.vitalSigns || null);
        setUrgencyLevel(session.urgency_level || session.urgencyLevel || 'routine');
        setIsConcluded(Boolean(session.is_concluded || session.isConcluded));
        setIsLocked(Boolean(session.is_locked || session.isLocked));
        setLockedAt(session.locked_at || session.lockedAt || null);
        setLockedBy(session.locked_by || session.lockedBy || null);
        setAddendums(session.addendums || []);
        setMessages(session.history || []);
        setLiveAnalysis({
          identifiedSymptoms: session.identified_symptoms || session.liveAnalysis?.identifiedSymptoms || [],
          redFlagDetected: (session.urgency_level || session.urgencyLevel) === 'emergency',
          redFlagDetails: null,
          confidenceScore: session.is_concluded || session.isConcluded ? 95 : 55,
          currentHypotheses: session.hypotheses || session.liveAnalysis?.currentHypotheses || []
        });
        setSoapReport(session.soap_report || session.soapReport || null);
        setIsHistoryOpen(false);
      }
    } catch (err) {
      console.error(err);
      setErrorMessage('Gagal memuat sesi yang dipilih.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleOpenSoapDirectly = (sessionOrReport) => {
    if (!sessionOrReport) return;
    if (sessionOrReport.soap_report || sessionOrReport.soapReport) {
      setSessionId(sessionOrReport.id || sessionOrReport.sessionId || null);
      setActiveBookingId(sessionOrReport.booking_id || sessionOrReport.bookingId || null);
      setIsLocked(Boolean(sessionOrReport.is_locked || sessionOrReport.isLocked));
      setLockedAt(sessionOrReport.locked_at || sessionOrReport.lockedAt || null);
      setLockedBy(sessionOrReport.locked_by || sessionOrReport.lockedBy || null);
      setAddendums(sessionOrReport.addendums || []);
      setSoapReport(sessionOrReport.soap_report || sessionOrReport.soapReport);
    } else {
      setSoapReport(sessionOrReport);
    }
    setIsPatientsOpen(false);
    setIsHistoryOpen(false);
    setIsSoapOpen(true);
  };

  const handleStartConsultationForPatient = (patient) => {
    setIsPatientsOpen(false);
    setPreselectedPatientForTriage(patient || null);
    setIsTriageOpen(true);
  };

  const actionItems = [
    {
      id: 'new',
      label: 'Sesi Baru',
      icon: RotateCcw,
      onClick: () => setIsTriageOpen(true),
      primary: true
    },
    {
      id: 'patients',
      label: 'Data Pasien',
      icon: Users,
      onClick: () => setIsPatientsOpen(true)
    },
    {
      id: 'history',
      label: 'Riwayat',
      icon: History,
      onClick: () => setIsHistoryOpen(true)
    }
  ];

  return (
    <div className="flex flex-col flex-1 bg-slate-100 pb-16 md:pb-0">
      {errorMessage && (
        <div className="bg-rose-50 border-b border-rose-300 px-4 py-2.5 text-xs text-rose-800 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 max-w-7xl mx-auto w-full flex-1">
            <AlertCircle className="w-4 h-4 text-rose-700 shrink-0" />
            <span>{errorMessage}</span>
          </div>
          <div className="flex items-center gap-2">
            {onGoToCredits && /kredit/i.test(errorMessage) && (
              <button
                type="button"
                onClick={onGoToCredits}
                className="inline-flex items-center gap-1 px-3 py-1.5 bg-emerald-700 text-white text-[11px] font-bold uppercase tracking-wider cursor-pointer"
              >
                <Coins className="w-3.5 h-3.5" />
                <span>Isi Kredit AI</span>
              </button>
            )}
            <button
              onClick={() => setErrorMessage(null)}
              className="text-rose-600 hover:text-rose-900 text-xs font-bold uppercase tracking-wider px-2 cursor-pointer"
            >
              Tutup
            </button>
          </div>
        </div>
      )}

      {/* Mobile / Tablet Compact Cockpit Bar (< lg) */}
      <div className="lg:hidden bg-white border-b border-slate-300">
        <div className="px-3 py-2.5 flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-7 h-7 bg-emerald-700 text-white flex items-center justify-center border border-emerald-900 shrink-0">
              <Stethoscope className="w-3.5 h-3.5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-900 truncate">
                Clinical Co-Pilot AI
              </h2>
            </div>
          </div>
          <div className="flex items-center gap-1.5 flex-wrap">
            {aiCredits !== null && (
              <button
                type="button"
                onClick={onGoToCredits}
                className="inline-flex items-center gap-1 px-2 py-1 text-[10px] font-mono font-bold bg-indigo-50 border border-indigo-200 text-indigo-900 cursor-pointer"
                title="Klik untuk isi ulang kredit AI"
              >
                <Coins className="w-3 h-3 text-indigo-700" />
                <span>{aiCredits} Kredit</span>
              </button>
            )}
            <UrgencyBadge urgencyLevel={urgencyLevel} />
            <span className="px-2 py-1 text-[10px] font-mono font-bold bg-white border border-slate-300 text-slate-800">
              #{sessionTurn}
            </span>
          </div>
        </div>

        {/* 3-Cell Relocated Action Strip on Mobile/Tablet */}
        <div className="grid grid-cols-3 divide-x divide-slate-300 border-b border-slate-300">
          {actionItems.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                onClick={item.onClick}
                className={`flex flex-col sm:flex-row items-center justify-center gap-1 py-2.5 px-1.5 text-[10px] sm:text-xs font-bold uppercase tracking-wider transition-colors cursor-pointer min-h-[44px] ${
                  item.primary
                    ? 'bg-emerald-700 text-white hover:bg-emerald-800'
                    : 'bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{item.shortLabel || item.label}</span>
              </button>
            );
          })}
        </div>

        {/* Pane Switcher */}
        <div className="grid grid-cols-2 divide-x divide-slate-300">
          <button
            onClick={() => setMobilePane('chat')}
            className={`flex items-center justify-center gap-1.5 py-2.5 text-xs font-bold uppercase tracking-wider cursor-pointer min-h-[44px] ${
              mobilePane === 'chat' ? 'bg-slate-900 text-white' : 'bg-white text-slate-600'
            }`}
          >
            <MessageSquare className="w-3.5 h-3.5" />
            <span>Wawancara AI</span>
          </button>
          <button
            onClick={() => setMobilePane('panel')}
            className={`flex items-center justify-center gap-1.5 py-2.5 text-xs font-bold uppercase tracking-wider cursor-pointer min-h-[44px] ${
              mobilePane === 'panel' ? 'bg-slate-900 text-white' : 'bg-white text-slate-600'
            }`}
          >
            <Activity className="w-3.5 h-3.5" />
            <span>Live Chart & BodyMap</span>
          </button>
        </div>
      </div>

      {/* Main 3-Column Swiss Clinical Cockpit */}
      <main className="flex-1 flex flex-col lg:flex-row max-w-7xl w-full mx-auto lg:h-[calc(100vh-4rem)] lg:overflow-hidden border-x border-slate-300">
        {/* Column 1: Left Clinical Dock (Desktop lg+) */}
        <aside className="hidden lg:flex lg:w-56 xl:w-60 shrink-0 bg-slate-50 border-r border-slate-300 flex-col justify-between">
          <div>
            {/* Workspace Identity Block (Relocated Title + Status) */}
            <div className="p-4 bg-white border-b border-slate-300 space-y-2.5">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 bg-emerald-700 text-white flex items-center justify-center border border-emerald-900 shrink-0">
                  <Stethoscope className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-900 leading-tight">
                    Clinical Co-Pilot AI
                  </h2>
                  <p className="text-[10px] font-mono text-slate-500">KHUSUS NAKES</p>
                </div>
              </div>
              <p className="text-[11px] text-slate-600 leading-relaxed">
                Wawancara Anamnesis Terpimpin, BodyMap & Generator SOAP.
              </p>
              <div className="pt-1 flex flex-col gap-1.5">
                <UrgencyBadge urgencyLevel={urgencyLevel} />
                <div className="flex items-center justify-between px-2.5 py-1.5 bg-slate-50 border border-slate-300 text-[11px] font-mono text-slate-700">
                  <span className="flex items-center gap-1.5">
                    <Activity className="w-3.5 h-3.5 text-emerald-700" />
                    GILIRAN
                  </span>
                  <strong className="text-slate-900">#{sessionTurn}</strong>
                </div>
                {aiCredits !== null && (
                  <button
                    type="button"
                    onClick={onGoToCredits}
                    className="flex items-center justify-between px-2.5 py-1.5 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-[11px] font-mono text-indigo-900 cursor-pointer"
                    title="Klik untuk isi ulang kredit AI"
                  >
                    <span className="flex items-center gap-1.5 font-sans font-bold uppercase tracking-wider">
                      <Coins className="w-3.5 h-3.5 text-indigo-700" />
                      Kredit AI
                    </span>
                    <strong>{aiCredits}</strong>
                  </button>
                )}
              </div>
            </div>

            {/* Relocated Action Buttons Stack */}
            <div className="divide-y divide-slate-300 border-b border-slate-300">
              {actionItems.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    onClick={item.onClick}
                    className={`w-full flex items-center gap-2.5 px-4 py-3 text-xs font-bold uppercase tracking-wider text-left transition-colors cursor-pointer min-h-[44px] ${
                      item.primary
                        ? 'bg-emerald-700 text-white hover:bg-emerald-800'
                        : 'bg-white text-slate-800 hover:bg-slate-900 hover:text-white'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="p-4 text-[11px] text-slate-500 leading-relaxed border-t border-slate-200 bg-white">
            <span className="swiss-label block text-slate-700 mb-1">Alur Kerja</span>
            Mulai sesi baru atau pilih pasien dari antrean klinik, lakukan anamnesis 1-pertanyaan, lalu cetak SOAP.
          </div>
        </aside>

        {/* Column 2: Center Anamnesis Chat */}
        <section
          className={`${
            mobilePane === 'chat' ? 'flex' : 'hidden lg:flex'
          } flex-1 flex-col min-w-0 h-[calc(100vh-14.5rem)] md:h-[calc(100vh-11rem)] lg:h-full bg-white lg:border-r border-slate-300`}
        >
          <ChatWindow
            messages={messages}
            isLoading={isLoading}
            activePatient={activePatient}
            vitalSigns={vitalSigns}
            hasSession={Boolean(sessionId)}
            aiCredits={aiCredits}
            onStartNew={() => setIsTriageOpen(true)}
            onGoToCredits={onGoToCredits}
          />
          <MessageInput
            onSendMessage={handleSendMessage}
            disabled={isLoading || loadingConclude || !sessionId}
            hasSession={Boolean(sessionId)}
          />
        </section>

        {/* Column 3: Right Live Monitor & BodyMap */}
        <div className={`${mobilePane === 'panel' ? 'block' : 'hidden lg:block'} lg:w-88 xl:w-96 shrink-0 lg:h-full`}>
          <LiveSummaryPanel
            liveAnalysis={liveAnalysis}
            urgencyLevel={urgencyLevel}
            isConcluded={isConcluded}
            onConclude={handleConclude}
            loadingConclude={loadingConclude}
            therapyMode={therapyMode}
            onChangeTherapyMode={setTherapyMode}
            hasSession={Boolean(sessionId)}
          />
        </div>
      </main>

      <SoapModal
        isOpen={isSoapOpen}
        onClose={() => setIsSoapOpen(false)}
        soapReport={soapReport}
        sessionId={sessionId}
        isLocked={isLocked}
        lockedAt={lockedAt}
        lockedBy={lockedBy}
        addendums={addendums}
        onLockSession={handleLockSession}
        onAddAddendum={handleAddAddendum}
        bookingId={activeBookingId}
        onCompleteAndInvoice={handleCompleteAndInvoice}
      />
      <HistoryModal
        isOpen={isHistoryOpen}
        onClose={() => setIsHistoryOpen(false)}
        onSelectSession={handleSelectSessionFromHistory}
        onOpenSoapForSession={handleOpenSoapDirectly}
      />
      <TriageModal
        isOpen={isTriageOpen}
        onClose={() => {
          setIsTriageOpen(false);
          setPreselectedPatientForTriage(null);
        }}
        onStartWithTriage={(data) => {
          setPreselectedPatientForTriage(null);
          initNewSession(data);
        }}
        preselectedPatient={preselectedPatientForTriage}
      />
      <PatientsManagementModal
        isOpen={isPatientsOpen}
        onClose={() => setIsPatientsOpen(false)}
        onStartConsultationForPatient={handleStartConsultationForPatient}
        onOpenSoapReport={handleOpenSoapDirectly}
      />
    </div>
  );
}
