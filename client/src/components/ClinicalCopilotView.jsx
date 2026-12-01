import React, { useState, useEffect, useCallback } from 'react';
import Header from './Header';
import ChatWindow from './ChatWindow';
import MessageInput from './MessageInput';
import LiveSummaryPanel from './LiveSummaryPanel';
import SettingsModal from './SettingsModal';
import SoapModal from './SoapModal';
import HistoryModal from './HistoryModal';
import TriageModal from './TriageModal';
import PatientsManagementModal from './PatientsManagementModal';
import { apiStartSession, apiSendMessage, apiConcludeSession, apiGetSessionDetail, getSavedConfig } from '../services/api';
import { AlertCircle, MessageSquare, Activity } from 'lucide-react';

export default function ClinicalCopilotView({ pendingBooking, onClearPendingBooking }) {
  const [sessionId, setSessionId] = useState(null);
  const [sessionTurn, setSessionTurn] = useState(1);
  const [urgencyLevel, setUrgencyLevel] = useState('routine');
  const [isConcluded, setIsConcluded] = useState(false);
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

  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isSoapOpen, setIsSoapOpen] = useState(false);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [isTriageOpen, setIsTriageOpen] = useState(false);
  const [isPatientsOpen, setIsPatientsOpen] = useState(false);
  const [soapReport, setSoapReport] = useState(null);

  // Mobile/Tablet view switcher: 'chat' | 'panel'
  const [mobilePane, setMobilePane] = useState('chat');

  const initNewSession = useCallback(async (triageData = {}) => {
    try {
      setErrorMessage(null);
      setIsLoading(true);
      const res = await apiStartSession(triageData);
      setSessionId(res.sessionId);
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
      setSoapReport(null);
      setIsTriageOpen(false);
    } catch (err) {
      console.error(err);
      setErrorMessage(err.message || 'Gagal memulai sesi. Pastikan server backend sudah berjalan.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (pendingBooking) {
      initNewSession({
        bookingId: pendingBooking.id,
        patientId: pendingBooking.patient_id || undefined,
        patientData: pendingBooking.patient_id
          ? undefined
          : {
              name: pendingBooking.patient_name,
              phone: pendingBooking.patient_phone,
              address: pendingBooking.patient_address,
              gender: 'L',
              age: 30
            }
      });
      if (onClearPendingBooking) onClearPendingBooking();
    } else if (!sessionId) {
      initNewSession();
    }
  }, [pendingBooking, onClearPendingBooking, sessionId, initNewSession]);

  const handleSendMessage = async (text) => {
    if (!sessionId || isLoading) return;

    const config = getSavedConfig();
    if (!config.apiKey) {
      setIsSettingsOpen(true);
      setErrorMessage('Silakan isi API Key Anda terlebih dahulu pada jendela Pengaturan API.');
      return;
    }

    setErrorMessage(null);
    const updatedMessages = [...messages, { role: 'user', content: text }];
    setMessages(updatedMessages);
    setIsLoading(true);

    try {
      const res = await apiSendMessage(sessionId, text);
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
      const res = await apiConcludeSession(sessionId);
      setSoapReport(res.soapReport);
      setIsSoapOpen(true);
      setIsConcluded(true);
    } catch (err) {
      console.error(err);
      setErrorMessage(err.message || 'Gagal menyusun resume medis SOAP.');
    } finally {
      setLoadingConclude(false);
    }
  };

  const handleSelectSessionFromHistory = async (targetSessionId) => {
    try {
      setIsLoading(true);
      setErrorMessage(null);
      const session = await apiGetSessionDetail(targetSessionId);
      if (session) {
        setSessionId(session.id || session.sessionId);
        setSessionTurn(session.turn || 1);
        setActivePatient(session.patients || session.patientInfo || null);
        setVitalSigns(session.vital_signs || session.vitalSigns || null);
        setUrgencyLevel(session.urgency_level || session.urgencyLevel || 'routine');
        setIsConcluded(Boolean(session.is_concluded || session.isConcluded));
        setMessages(session.history || []);
        setLiveAnalysis({
          identifiedSymptoms: session.identified_symptoms || session.liveAnalysis?.identifiedSymptoms || [],
          redFlagDetected: false,
          redFlagDetails: null,
          confidenceScore: 70,
          currentHypotheses: session.hypotheses || session.liveAnalysis?.currentHypotheses || []
        });
        if (session.soap_report || session.soapReport) {
          setSoapReport(session.soap_report || session.soapReport);
        }
        setIsHistoryOpen(false);
      }
    } catch (err) {
      console.error(err);
      setErrorMessage('Gagal memuat sesi yang dipilih.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleOpenSoapDirectly = (report) => {
    setSoapReport(report);
    setIsSoapOpen(true);
  };

  const handleStartConsultationForPatient = () => {
    setIsPatientsOpen(false);
    setIsTriageOpen(true);
  };

  return (
    <div className="flex flex-col flex-1 bg-slate-100 pb-16 md:pb-0">
      <Header
        onOpenSettings={() => setIsSettingsOpen(true)}
        onNewSession={() => setIsTriageOpen(true)}
        onOpenHistory={() => setIsHistoryOpen(true)}
        onOpenPatients={() => setIsPatientsOpen(true)}
        sessionTurn={sessionTurn}
        urgencyLevel={urgencyLevel}
      />

      {errorMessage && (
        <div className="bg-rose-50 border-b border-rose-200 px-4 py-2.5 text-xs text-rose-700 flex items-center justify-between">
          <div className="flex items-center gap-2 max-w-5xl mx-auto w-full">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{errorMessage}</span>
          </div>
          <button
            onClick={() => setErrorMessage(null)}
            className="text-rose-500 hover:text-rose-800 text-xs font-semibold px-2 cursor-pointer"
          >
            Tutup
          </button>
        </div>
      )}

      {/* Mobile / Tablet Pane Switcher */}
      <div className="lg:hidden bg-white border-b border-slate-300 grid grid-cols-2 divide-x divide-slate-300">
        <button
          onClick={() => setMobilePane('chat')}
          className={`flex items-center justify-center gap-1.5 py-3 text-xs font-bold uppercase tracking-wider cursor-pointer min-h-[44px] ${
            mobilePane === 'chat' ? 'bg-slate-900 text-white' : 'bg-white text-slate-600'
          }`}
        >
          <MessageSquare className="w-3.5 h-3.5" />
          <span>Wawancara AI</span>
        </button>
        <button
          onClick={() => setMobilePane('panel')}
          className={`flex items-center justify-center gap-1.5 py-3 text-xs font-bold uppercase tracking-wider cursor-pointer min-h-[44px] ${
            mobilePane === 'panel' ? 'bg-slate-900 text-white' : 'bg-white text-slate-600'
          }`}
        >
          <Activity className="w-3.5 h-3.5" />
          <span>Live Chart & BodyMap</span>
        </button>
      </div>

      {/* Main 2-Column Workspace */}
      <main className="flex-1 flex flex-col lg:flex-row max-w-7xl w-full mx-auto overflow-hidden border-x border-slate-300">
        <section
          className={`${
            mobilePane === 'chat' ? 'flex' : 'hidden lg:flex'
          } flex-1 flex-col h-[calc(100vh-11.5rem)] md:h-[calc(100vh-8.5rem)] bg-white lg:border-r border-slate-300`}
        >
          <ChatWindow
            messages={messages}
            isLoading={isLoading}
            activePatient={activePatient}
            vitalSigns={vitalSigns}
          />
          <MessageInput
            onSendMessage={handleSendMessage}
            disabled={isLoading || loadingConclude}
          />
        </section>

        <div className={`${mobilePane === 'panel' ? 'block' : 'hidden lg:block'} lg:w-96 xl:w-[26rem] shrink-0`}>
          <LiveSummaryPanel
            liveAnalysis={liveAnalysis}
            urgencyLevel={urgencyLevel}
            isConcluded={isConcluded}
            onConclude={handleConclude}
            loadingConclude={loadingConclude}
          />
        </div>
      </main>

      <SettingsModal isOpen={isSettingsOpen} onClose={() => setIsSettingsOpen(false)} />
      <SoapModal isOpen={isSoapOpen} onClose={() => setIsSoapOpen(false)} soapReport={soapReport} />
      <HistoryModal
        isOpen={isHistoryOpen}
        onClose={() => setIsHistoryOpen(false)}
        onSelectSession={handleSelectSessionFromHistory}
        onOpenSoapForSession={handleOpenSoapDirectly}
      />
      <TriageModal
        isOpen={isTriageOpen}
        onClose={() => setIsTriageOpen(false)}
        onStartWithTriage={initNewSession}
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
