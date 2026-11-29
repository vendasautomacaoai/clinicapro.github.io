import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Brain,
  FileSearch,
  Mic,
  Pause,
  Play,
  Square,
  Stethoscope,
  Upload,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import type { ExamAnalysisRecord } from '../types.ts';

interface ClinicalAssistantOutput {
  clinicalSummary: string;
  relevantInfo: string[];
  hypothesesToConsider: string[];
  differentialDiagnoses: string[];
  alertSigns: string[];
  informationToInvestigate: string[];
  clinicalReferences: string[];
  disclaimer: string;
}

interface ConsultationSoapOutput {
  transcript: string;
  uncertainSegments: string[];
  clinicalSummary: string;
  soap: {
    subjective: string;
    objective: string;
    assessment: string;
    plan: string;
  };
  chiefComplaint: string;
  hpi: string;
  physicalExam: string;
  diagnosis: string;
  carePlan: string;
}

export interface AppliedSoapDraft {
  chiefComplaint: string;
  hpi: string;
  physicalExam: string;
  diagnosis: string;
  carePlan: string;
  clinicalNotes: string;
  soap: {
    subjective: string;
    objective: string;
    assessment: string;
    plan: string;
  };
}

interface ClinicalAiPanelProps {
  patientId: string;
  patientName: string;
  onApplyDraft: (draft: Partial<AppliedSoapDraft>) => void;
}

type AiSubTab = 'assistant' | 'exams' | 'consultation';

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const res = typeof reader.result === 'string' ? reader.result : '';
      const idx = res.indexOf(',');
      resolve(idx >= 0 ? res.slice(idx + 1) : res);
    };
    reader.onerror = () => reject(new Error('Erro ao ler arquivo.'));
    reader.readAsDataURL(file);
  });
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const res = typeof reader.result === 'string' ? reader.result : '';
      const idx = res.indexOf(',');
      resolve(idx >= 0 ? res.slice(idx + 1) : res);
    };
    reader.onerror = () => reject(new Error('Erro ao ler áudio gravado.'));
    reader.readAsDataURL(blob);
  });
}

export function ClinicalAiPanel({
  patientId,
  patientName,
  onApplyDraft,
}: ClinicalAiPanelProps) {
  const { authFetch } = useAuth();
  const [subTab, setSubTab] = useState<AiSubTab>('assistant');

  // 1. Clinical Assistant
  const [symptoms, setSymptoms] = useState('');
  const [clinicalQuestion, setClinicalQuestion] = useState('');
  const [assistantLoading, setAssistantLoading] = useState(false);
  const [assistantError, setAssistantError] = useState('');
  const [assistantResult, setAssistantResult] = useState<ClinicalAssistantOutput | null>(null);

  // 2. Exam / Imaging / Dental Radiograph Analyzer
  const [examFile, setExamFile] = useState<File | null>(null);
  const [examTextNotes, setExamTextNotes] = useState('');
  const [isDentalExam, setIsDentalExam] = useState(false);
  const [examLoading, setExamLoading] = useState(false);
  const [examError, setExamError] = useState('');
  const [examHistory, setExamHistory] = useState<ExamAnalysisRecord[]>([]);
  const [selectedExam, setSelectedExam] = useState<ExamAnalysisRecord | null>(null);

  // 3. Consultation Audio Recorder & SOAP
  const [consentDocumented, setConsentDocumented] = useState(false);
  const [recState, setRecState] = useState<'idle' | 'recording' | 'paused'>('idle');
  const [elapsedSec, setElapsedSec] = useState(0);
  const [manualTranscript, setManualTranscript] = useState('');
  const [recordedAudioBlob, setRecordedAudioBlob] = useState<Blob | null>(null);
  const [soapLoading, setSoapLoading] = useState(false);
  const [soapError, setSoapError] = useState('');
  const [soapResult, setSoapResult] = useState<ConsultationSoapOutput | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    if (!patientId) return;
    let active = true;
    async function loadExams() {
      const res = await authFetch(`/api/admin/patients/${patientId}/exam-analyses`);
      if (res.ok && active) {
        const data = (await res.json()) as { analyses: ExamAnalysisRecord[] };
        setExamHistory(data.analyses || []);
        setSelectedExam((data.analyses || [])[0] || null);
      }
    }
    void loadExams();
    return () => {
      active = false;
    };
  }, [patientId, authFetch]);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  async function handleRunAssistant(e: React.FormEvent) {
    e.preventDefault();
    setAssistantError('');
    setAssistantLoading(true);
    try {
      const res = await authFetch('/api/ai/clinical-assistant', {
        method: 'POST',
        body: JSON.stringify({ patientId, symptoms, clinicalQuestion }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAssistantError(data.error || 'Falha ao consultar assistente clínico.');
        return;
      }
      setAssistantResult(data.analysis);
    } catch {
      setAssistantError('Erro de comunicação ao consultar IA clínica.');
    } finally {
      setAssistantLoading(false);
    }
  }

  async function handleAnalyzeExam(e: React.FormEvent) {
    e.preventDefault();
    setExamError('');
    setExamLoading(true);
    try {
      let fileBase64 = '';
      let mimeType = '';
      let fileName = 'observacoes-exame.txt';
      if (examFile) {
        fileBase64 = await fileToBase64(examFile);
        mimeType = examFile.type || 'image/jpeg';
        fileName = examFile.name;
      }

      const res = await authFetch('/api/ai/analyze-exam', {
        method: 'POST',
        body: JSON.stringify({
          patientId,
          fileName,
          mimeType,
          fileBase64,
          examTextNotes,
          isDental: isDentalExam,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setExamError(data.error || 'Falha ao analisar exame.');
        return;
      }
      setExamHistory((prev) => [data.analysis, ...prev]);
      setSelectedExam(data.analysis);
      setExamFile(null);
      setExamTextNotes('');
    } catch {
      setExamError('Erro de comunicação ao enviar exame para IA.');
    } finally {
      setExamLoading(false);
    }
  }

  async function startRecording() {
    if (!consentDocumented) {
      setSoapError('Confirme o consentimento documentado do paciente antes de iniciar a gravação.');
      return;
    }
    setSoapError('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      chunksRef.current = [];
      const recorder = new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        setRecordedAudioBlob(blob);
        stream.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      };

      recorder.start(1000);
      setElapsedSec(0);
      setRecordedAudioBlob(null);
      setRecState('recording');
      if (timerRef.current) window.clearInterval(timerRef.current);
      timerRef.current = window.setInterval(() => {
        setElapsedSec((prev) => prev + 1);
      }, 1000);
    } catch {
      setSoapError(
        'Não foi possível acessar o microfone neste dispositivo. Você pode colar ou digitar a transcrição manualmente abaixo.',
      );
    }
  }

  function pauseRecording() {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
      mediaRecorderRef.current.pause();
      setRecState('paused');
      if (timerRef.current) window.clearInterval(timerRef.current);
    }
  }

  function resumeRecording() {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'paused') {
      mediaRecorderRef.current.resume();
      setRecState('recording');
      if (timerRef.current) window.clearInterval(timerRef.current);
      timerRef.current = window.setInterval(() => {
        setElapsedSec((prev) => prev + 1);
      }, 1000);
    }
  }

  function stopRecording() {
    if (timerRef.current) window.clearInterval(timerRef.current);
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    setRecState('idle');
  }

  async function handleGenerateSoap(useManualOnly = false) {
    if (!consentDocumented) {
      setSoapError('O consentimento do paciente é obrigatório.');
      return;
    }
    setSoapError('');
    setSoapLoading(true);
    try {
      let audioBase64 = '';
      let audioMimeType = '';
      if (!useManualOnly && recordedAudioBlob) {
        audioBase64 = await blobToBase64(recordedAudioBlob);
        audioMimeType = recordedAudioBlob.type || 'audio/webm';
      }
      const res = await authFetch('/api/ai/transcribe-consultation', {
        method: 'POST',
        body: JSON.stringify({
          patientId,
          consentDocumented,
          audioBase64: audioBase64 || undefined,
          audioMimeType: audioMimeType || undefined,
          manualTranscript: manualTranscript.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setSoapError(data.error || 'Erro ao transcrever e gerar rascunho SOAP.');
        return;
      }
      setSoapResult(data);
      setManualTranscript(data.transcript || manualTranscript);
    } catch {
      setSoapError('Falha ao conectar ao serviço de transcrição e IA clínica.');
    } finally {
      setSoapLoading(false);
    }
  }

  const mm = String(Math.floor(elapsedSec / 60)).padStart(2, '0');
  const ss = String(elapsedSec % 60).padStart(2, '0');

  return (
    <section className="bg-white border border-slate-200/80 rounded-2xl p-5 sm:p-6 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
        <div className="flex items-center gap-2.5">
          <Brain className="w-5 h-5 text-[#0EA5E9] shrink-0" aria-hidden="true" />
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Inteligência Artificial Clínica Assistida · {patientName}
            </h3>
            <p className="text-xs text-slate-500">
              Apoio à decisão, leitura auxiliar de exames e estruturação SOAP. Toda conduta exige
              aprovação do profissional.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setSubTab('assistant')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border whitespace-nowrap ${
              subTab === 'assistant'
                ? 'bg-sky-50 text-[#0284C7] border-sky-200'
                : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
            }`}
          >
            <Stethoscope className="w-3.5 h-3.5" aria-hidden="true" />
            Assistente Clínico
          </button>
          <button
            type="button"
            onClick={() => setSubTab('exams')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border whitespace-nowrap ${
              subTab === 'exams'
                ? 'bg-sky-50 text-[#0284C7] border-sky-200'
                : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
            }`}
          >
            <FileSearch className="w-3.5 h-3.5" aria-hidden="true" />
            Análise de Exames
          </button>
          <button
            type="button"
            onClick={() => setSubTab('consultation')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border whitespace-nowrap ${
              subTab === 'consultation'
                ? 'bg-sky-50 text-[#0284C7] border-sky-200'
                : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
            }`}
          >
            <Mic className="w-3.5 h-3.5" aria-hidden="true" />
            Escuta & SOAP
          </button>
        </div>
      </div>

      {/* 1. Clinical Assistant */}
      {subTab === 'assistant' && (
        <div className="space-y-4">
          <form onSubmit={handleRunAssistant} className="space-y-3">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Sintomas & Dados Clínicos Atuais
                </label>
                <textarea
                  rows={3}
                  value={symptoms}
                  onChange={(e) => setSymptoms(e.target.value)}
                  placeholder="Descreva os sintomas relatados, tempo de evolução, achados relevantes..."
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Dúvida Clínica / Apoio à Investigação
                </label>
                <textarea
                  rows={3}
                  value={clinicalQuestion}
                  onChange={(e) => setClinicalQuestion(e.target.value)}
                  placeholder="Ex: Organizar diagnósticos diferenciais, sinais de alerta ou exames a considerar..."
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                />
              </div>
            </div>
            {assistantError && (
              <div role="alert" className="p-3 text-xs text-red-800 bg-red-50 border border-red-200 rounded-lg">
                {assistantError}
              </div>
            )}
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={assistantLoading}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#0EA5E9] hover:bg-[#0284C7] rounded-lg disabled:opacity-60 transition-colors"
              >
                <Brain className="w-3.5 h-3.5" aria-hidden="true" />
                {assistantLoading ? 'Analisando quadro...' : 'Analisar com IA Clínica'}
              </button>
            </div>
          </form>

          {assistantResult && (
            <div className="space-y-3 pt-3 border-t border-slate-100">
              <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-900 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{assistantResult.disclaimer}</span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg md:col-span-2">
                  <p className="font-semibold text-slate-900 mb-1">1. Resumo Clínico</p>
                  <p className="text-slate-700 leading-relaxed">{assistantResult.clinicalSummary}</p>
                </div>
                <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg">
                  <p className="font-semibold text-slate-900 mb-1">2. Informações Relevantes</p>
                  <ul className="list-disc pl-4 space-y-1 text-slate-700">
                    {assistantResult.relevantInfo.map((i, idx) => (
                      <li key={idx}>{i}</li>
                    ))}
                  </ul>
                </div>
                <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg">
                  <p className="font-semibold text-slate-900 mb-1">3. Hipóteses a Considerar</p>
                  <ul className="list-disc pl-4 space-y-1 text-slate-700">
                    {assistantResult.hypothesesToConsider.map((i, idx) => (
                      <li key={idx}>{i}</li>
                    ))}
                  </ul>
                </div>
                <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg">
                  <p className="font-semibold text-slate-900 mb-1">4. Diagnósticos Diferenciais</p>
                  <ul className="list-disc pl-4 space-y-1 text-slate-700">
                    {assistantResult.differentialDiagnoses.map((i, idx) => (
                      <li key={idx}>{i}</li>
                    ))}
                  </ul>
                </div>
                <div className="p-3.5 bg-red-50/70 border border-red-200 rounded-lg">
                  <p className="font-semibold text-red-900 mb-1">5. Sinais de Alerta</p>
                  <ul className="list-disc pl-4 space-y-1 text-red-800">
                    {assistantResult.alertSigns.map((i, idx) => (
                      <li key={idx}>{i}</li>
                    ))}
                  </ul>
                </div>
                <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg">
                  <p className="font-semibold text-slate-900 mb-1">6. Investigação Complementar</p>
                  <ul className="list-disc pl-4 space-y-1 text-slate-700">
                    {assistantResult.informationToInvestigate.map((i, idx) => (
                      <li key={idx}>{i}</li>
                    ))}
                  </ul>
                </div>
                <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg">
                  <p className="font-semibold text-slate-900 mb-1">7. Referências e Fontes</p>
                  <ul className="list-disc pl-4 space-y-1 text-slate-700">
                    {assistantResult.clinicalReferences.map((i, idx) => (
                      <li key={idx}>{i}</li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() =>
                    onApplyDraft({
                      hpi: symptoms || assistantResult.clinicalSummary,
                      clinicalNotes: `Apoio IA Clínica (revisar): ${assistantResult.clinicalSummary}`,
                    })
                  }
                  className="px-3.5 py-2 text-xs font-medium text-[#0284C7] bg-sky-50 hover:bg-sky-100 rounded-lg transition-colors"
                >
                  Inserir Resumo no Rascunho do Prontuário
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* 2. Exam & Imaging Analysis */}
      {subTab === 'exams' && (
        <div className="space-y-4">
          <form onSubmit={handleAnalyzeExam} className="space-y-3">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg space-y-2">
                <label className="block text-xs font-medium text-slate-700">
                  Arquivo do Exame (PDF, JPG, PNG — Máx. 6 MB)
                </label>
                <label className="flex items-center justify-center gap-2 px-3 py-4 bg-white border border-dashed border-slate-300 rounded-lg cursor-pointer hover:border-[#0EA5E9] text-xs text-slate-600 transition-colors">
                  <Upload className="w-4 h-4 text-[#0EA5E9]" aria-hidden="true" />
                  <span className="truncate">
                    {examFile ? examFile.name : 'Selecionar PDF, Radiografia ou Laudo'}
                  </span>
                  <input
                    type="file"
                    accept="application/pdf,image/jpeg,image/png,image/webp"
                    onChange={(e) => setExamFile(e.target.files?.[0] || null)}
                    className="sr-only"
                  />
                </label>
                <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer pt-1">
                  <input
                    type="checkbox"
                    checked={isDentalExam}
                    onChange={(e) => setIsDentalExam(e.target.checked)}
                    className="rounded border-slate-300 text-[#0EA5E9] focus:ring-[#0EA5E9]"
                  />
                  Exame ou radiografia odontológica
                </label>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Texto Complementar / Resultados Digitados (Opcional)
                </label>
                <textarea
                  rows={4}
                  value={examTextNotes}
                  onChange={(e) => setExamTextNotes(e.target.value)}
                  placeholder="Cole resultados laboratoriais ou descreva o contexto da imagem para comparação..."
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                />
              </div>
            </div>

            {examError && (
              <div role="alert" className="p-3 text-xs text-red-800 bg-red-50 border border-red-200 rounded-lg">
                {examError}
              </div>
            )}

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={examLoading}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#0EA5E9] hover:bg-[#0284C7] rounded-lg disabled:opacity-60 transition-colors"
              >
                <FileSearch className="w-3.5 h-3.5" aria-hidden="true" />
                {examLoading ? 'Analisando exame...' : 'Realizar Análise Auxiliar'}
              </button>
            </div>
          </form>

          {examHistory.length > 0 && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 pt-3 border-t border-slate-100">
              <div className="space-y-2">
                <p className="text-xs font-semibold text-slate-800">
                  Histórico de Análises ({examHistory.length})
                </p>
                <div className="space-y-1.5 max-h-64 overflow-y-auto">
                  {examHistory.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setSelectedExam(item)}
                      className={`w-full text-left p-2.5 rounded-lg border text-xs ${
                        selectedExam?.id === item.id
                          ? 'bg-sky-50 border-sky-200 text-sky-950'
                          : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-white'
                      }`}
                    >
                      <p className="font-semibold truncate">{item.examType}</p>
                      <p className="font-mono text-[11px] text-slate-500 truncate">
                        {item.createdAt.slice(0, 10)} · {item.fileName}
                      </p>
                    </button>
                  ))}
                </div>
              </div>

              {selectedExam && (
                <div className="lg:col-span-2 space-y-3 text-xs">
                  <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-amber-900">
                    {selectedExam.disclaimer}
                  </div>
                  <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-slate-900">{selectedExam.examType}</span>
                      <span className="font-mono text-[11px] text-slate-500">
                        {selectedExam.fileName}
                      </span>
                    </div>
                    <p className="text-slate-700 leading-relaxed">{selectedExam.extractedSummary}</p>
                    {selectedExam.outOfRangeFindings.length > 0 && (
                      <div>
                        <p className="font-semibold text-red-800 mb-1">
                          Valores / Achados que Merecem Atenção:
                        </p>
                        <ul className="list-disc pl-4 space-y-0.5 text-red-700">
                          {selectedExam.outOfRangeFindings.map((f, i) => (
                            <li key={i}>{f}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                    <div>
                      <p className="font-semibold text-slate-800">Comparação Anterior:</p>
                      <p className="text-slate-600">{selectedExam.comparisonNotes}</p>
                    </div>
                    <div>
                      <p className="font-semibold text-slate-800">Limitações Técnicas:</p>
                      <p className="text-slate-600">{selectedExam.limitations}</p>
                    </div>
                    {selectedExam.suggestedEvaluationPoints.length > 0 && (
                      <div>
                        <p className="font-semibold text-slate-800 mb-1">
                          Pontos para Avaliação Profissional:
                        </p>
                        <ul className="list-disc pl-4 space-y-0.5 text-slate-700">
                          {selectedExam.suggestedEvaluationPoints.map((p, i) => (
                            <li key={i}>{p}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* 3. Consultation Audio Recorder & SOAP */}
      {subTab === 'consultation' && (
        <div className="space-y-4">
          <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <label className="inline-flex items-start gap-2.5 text-xs text-slate-800 cursor-pointer">
              <input
                type="checkbox"
                checked={consentDocumented}
                onChange={(e) => setConsentDocumented(e.target.checked)}
                className="mt-0.5 rounded border-slate-300 text-[#0EA5E9] focus:ring-[#0EA5E9]"
              />
              <span>
                <strong>Consentimento documentado:</strong> Paciente e participantes autorizaram a
                gravação e transcrição assistida desta consulta para apoio ao prontuário.
              </span>
            </label>

            <div className="flex items-center gap-2 shrink-0">
              {recState === 'recording' && (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-mono text-red-800 bg-red-50 border border-red-200 rounded-md">
                  <span className="w-2 h-2 rounded-full bg-red-600" aria-hidden="true" />
                  REC {mm}:{ss}
                </span>
              )}
              {recState === 'paused' && (
                <span className="px-2.5 py-1 text-xs font-mono text-amber-800 bg-amber-50 border border-amber-200 rounded-md">
                  PAUSADO {mm}:{ss}
                </span>
              )}
              {recState === 'idle' && (
                <button
                  type="button"
                  onClick={() => void startRecording()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#0EA5E9] hover:bg-[#0284C7] rounded-lg whitespace-nowrap transition-colors"
                >
                  <Mic className="w-3.5 h-3.5" aria-hidden="true" />
                  Iniciar Gravação
                </button>
              )}
              {recState === 'recording' && (
                <>
                  <button
                    type="button"
                    onClick={pauseRecording}
                    className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium text-amber-900 bg-amber-100 hover:bg-amber-200 rounded-lg"
                  >
                    <Pause className="w-3.5 h-3.5" aria-hidden="true" />
                    Pausar
                  </button>
                  <button
                    type="button"
                    onClick={stopRecording}
                    className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium text-white bg-red-700 hover:bg-red-800 rounded-lg"
                  >
                    <Square className="w-3.5 h-3.5" aria-hidden="true" />
                    Finalizar
                  </button>
                </>
              )}
              {recState === 'paused' && (
                <>
                  <button
                    type="button"
                    onClick={resumeRecording}
                    className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium text-[#0284C7] bg-sky-100 hover:bg-sky-200 rounded-lg"
                  >
                    <Play className="w-3.5 h-3.5" aria-hidden="true" />
                    Continuar
                  </button>
                  <button
                    type="button"
                    onClick={stopRecording}
                    className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium text-white bg-red-700 hover:bg-red-800 rounded-lg"
                  >
                    <Square className="w-3.5 h-3.5" aria-hidden="true" />
                    Finalizar
                  </button>
                </>
              )}
            </div>
          </div>

          {recordedAudioBlob && (
            <div className="flex flex-wrap items-center justify-between gap-3 p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-xs">
              <span className="text-emerald-900 font-medium">
                Áudio capturado ({Math.round(recordedAudioBlob.size / 1024)} KB) pronto para
                transcrição e estruturação SOAP.
              </span>
              <button
                type="button"
                disabled={soapLoading}
                onClick={() => void handleGenerateSoap(false)}
                className="px-3.5 py-1.5 font-semibold text-white bg-[#0EA5E9] hover:bg-[#0284C7] rounded-lg disabled:opacity-60 transition-colors"
              >
                {soapLoading ? 'Transcrevendo áudio...' : 'Transcrever Áudio e Gerar SOAP'}
              </button>
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Transcrição Editável da Consulta
            </label>
            <textarea
              rows={4}
              value={manualTranscript}
              onChange={(e) => setManualTranscript(e.target.value)}
              placeholder="A transcrição automática aparecerá aqui para revisão ou você pode colar/editar o texto da consulta e gerar o SOAP..."
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
            />
            <div className="mt-2 flex justify-end">
              <button
                type="button"
                disabled={soapLoading || !manualTranscript.trim()}
                onClick={() => void handleGenerateSoap(true)}
                className="px-3.5 py-2 text-xs font-medium text-[#0284C7] bg-sky-50 hover:bg-sky-100 rounded-lg disabled:opacity-50 transition-colors"
              >
                {soapLoading ? 'Estruturando...' : 'Gerar SOAP a partir do Texto Editado'}
              </button>
            </div>
          </div>

          {soapError && (
            <div role="alert" className="p-3 text-xs text-red-800 bg-red-50 border border-red-200 rounded-lg">
              {soapError}
            </div>
          )}

          {soapResult && (
            <div className="space-y-3 pt-3 border-t border-slate-100 text-xs">
              {soapResult.uncertainSegments.length > 0 && (
                <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-amber-900">
                  <p className="font-semibold mb-1">Trechos incertos identificados (revisar):</p>
                  <ul className="list-disc pl-4 space-y-0.5">
                    {soapResult.uncertainSegments.map((seg, i) => (
                      <li key={i}>{seg}</li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
                  <p className="font-semibold text-slate-900">S — Subjetivo</p>
                  <p className="mt-1 text-slate-700">{soapResult.soap.subjective}</p>
                </div>
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
                  <p className="font-semibold text-slate-900">O — Objetivo</p>
                  <p className="mt-1 text-slate-700">{soapResult.soap.objective}</p>
                </div>
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
                  <p className="font-semibold text-slate-900">A — Avaliação</p>
                  <p className="mt-1 text-slate-700">{soapResult.soap.assessment}</p>
                </div>
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
                  <p className="font-semibold text-slate-900">P — Plano</p>
                  <p className="mt-1 text-slate-700">{soapResult.soap.plan}</p>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <span className="text-slate-500">
                  Conteúdo não salvo automaticamente. Revise antes de aplicar ao rascunho.
                </span>
                <button
                  type="button"
                  onClick={() =>
                    onApplyDraft({
                      chiefComplaint: soapResult.chiefComplaint,
                      hpi: soapResult.hpi,
                      physicalExam: soapResult.physicalExam,
                      diagnosis: soapResult.diagnosis,
                      carePlan: soapResult.carePlan,
                      clinicalNotes: soapResult.clinicalSummary,
                      soap: soapResult.soap,
                    })
                  }
                  className="px-4 py-2 font-semibold text-white bg-[#0EA5E9] hover:bg-[#0284C7] rounded-lg transition-colors"
                >
                  Revisar e Aplicar ao Rascunho do Prontuário
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
