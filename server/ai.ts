import { GoogleGenAI, Type } from '@google/genai';

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    const err = new Error(
      'Recursos de inteligência artificial clínica indisponíveis no momento. O preenchimento manual do prontuário permanece ativo.',
    ) as Error & { statusCode?: number };
    err.statusCode = 503;
    throw err;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export interface ClinicalAssistantOutput {
  clinicalSummary: string;
  relevantInfo: string[];
  hypothesesToConsider: string[];
  differentialDiagnoses: string[];
  alertSigns: string[];
  informationToInvestigate: string[];
  clinicalReferences: string[];
  disclaimer: string;
}

export async function runClinicalAssistant(input: {
  patientContext: string;
  symptoms: string;
  clinicalQuestion: string;
  specialty: string;
}): Promise<ClinicalAssistantOutput> {
  const ai = getAiClient();
  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: [
      `Especialidade solicitante: ${input.specialty}`,
      `Contexto autorizado do prontuário:\n${input.patientContext}`,
      `Sintomas / Quadro relatado:\n${input.symptoms}`,
      `Objetivo / Dúvida clínica do profissional:\n${input.clinicalQuestion}`,
    ].join('\n\n'),
    config: {
      systemInstruction:
        'Você é um assistente clínico de apoio à decisão para médicos e dentistas habilitados, em Português (pt-BR). REGRAS ESTRITAS: (1) NUNCA confirme diagnóstico definitivo; (2) NUNCA prescreva medicamentos, doses ou determine tratamento definitivo; (3) NUNCA invente dados ausentes do paciente; (4) Sempre organize sua análise em 7 blocos objetivos (resumo clínico, informações relevantes, hipóteses a considerar, diagnósticos diferenciais, sinais de alerta, perguntas/exames complementares a investigar e referências clínicas gerais); (5) Deixe explícito que toda sugestão exige revisão e decisão do profissional responsável.',
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          clinicalSummary: { type: Type.STRING },
          relevantInfo: { type: Type.ARRAY, items: { type: Type.STRING } },
          hypothesesToConsider: { type: Type.ARRAY, items: { type: Type.STRING } },
          differentialDiagnoses: { type: Type.ARRAY, items: { type: Type.STRING } },
          alertSigns: { type: Type.ARRAY, items: { type: Type.STRING } },
          informationToInvestigate: { type: Type.ARRAY, items: { type: Type.STRING } },
          clinicalReferences: { type: Type.ARRAY, items: { type: Type.STRING } },
        },
        required: [
          'clinicalSummary',
          'relevantInfo',
          'hypothesesToConsider',
          'differentialDiagnoses',
          'alertSigns',
          'informationToInvestigate',
          'clinicalReferences',
        ],
      },
    },
  });

  const parsed = JSON.parse((response.text ?? '{}').trim()) as Omit<
    ClinicalAssistantOutput,
    'disclaimer'
  >;

  return {
    clinicalSummary: parsed.clinicalSummary || '',
    relevantInfo: Array.isArray(parsed.relevantInfo) ? parsed.relevantInfo : [],
    hypothesesToConsider: Array.isArray(parsed.hypothesesToConsider)
      ? parsed.hypothesesToConsider
      : [],
    differentialDiagnoses: Array.isArray(parsed.differentialDiagnoses)
      ? parsed.differentialDiagnoses
      : [],
    alertSigns: Array.isArray(parsed.alertSigns) ? parsed.alertSigns : [],
    informationToInvestigate: Array.isArray(parsed.informationToInvestigate)
      ? parsed.informationToInvestigate
      : [],
    clinicalReferences: Array.isArray(parsed.clinicalReferences)
      ? parsed.clinicalReferences
      : [],
    disclaimer:
      'Análise auxiliar gerada por IA de apoio clínico. Não confirma diagnóstico, não prescreve medicamentos e requer revisão integral pelo profissional habilitado.',
  };
}

export interface ExamAnalysisOutput {
  examType: string;
  extractedSummary: string;
  outOfRangeFindings: string[];
  comparisonNotes: string;
  limitations: string;
  suggestedEvaluationPoints: string[];
  disclaimer: string;
}

export async function runExamAnalysis(input: {
  fileBase64?: string;
  mimeType?: string;
  examTextNotes?: string;
  previousExamsContext?: string;
  isDental?: boolean;
}): Promise<ExamAnalysisOutput> {
  const ai = getAiClient();
  const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [];

  if (input.fileBase64 && input.mimeType) {
    parts.push({
      inlineData: {
        mimeType: input.mimeType,
        data: input.fileBase64,
      },
    });
  }

  parts.push({
    text: [
      input.isDental
        ? 'Contexto: Análise auxiliar de exame ou radiografia odontológica.'
        : 'Contexto: Análise auxiliar de exame laboratorial ou de imagem médica.',
      input.examTextNotes ? `Observações / texto adicional do exame:\n${input.examTextNotes}` : '',
      input.previousExamsContext
        ? `Exames anteriores do paciente para comparação:\n${input.previousExamsContext}`
        : 'Sem exames anteriores registrados para comparação.',
    ]
      .filter(Boolean)
      .join('\n\n'),
  });

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: { parts },
    config: {
      systemInstruction:
        'Você realiza leitura auxiliar de exames médicos e odontológicos para profissionais de saúde em Português (pt-BR). REGRAS CRÍTICAS: (1) Identifique o tipo de exame; (2) Extraia apenas valores e achados efetivamente legíveis no arquivo ou texto; (3) NUNCA invente valores ausentes nem emita laudo radiológico oficial ou diagnóstico definitivo; (4) Sinalize valores fora do intervalo de referência informado; (5) Compare com exames anteriores quando fornecidos; (6) Destaque limitações técnicas (baixa resolução, corte, dados ausentes) e pontos para avaliação presencial do profissional.',
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          examType: { type: Type.STRING },
          extractedSummary: { type: Type.STRING },
          outOfRangeFindings: { type: Type.ARRAY, items: { type: Type.STRING } },
          comparisonNotes: { type: Type.STRING },
          limitations: { type: Type.STRING },
          suggestedEvaluationPoints: { type: Type.ARRAY, items: { type: Type.STRING } },
        },
        required: [
          'examType',
          'extractedSummary',
          'outOfRangeFindings',
          'comparisonNotes',
          'limitations',
          'suggestedEvaluationPoints',
        ],
      },
    },
  });

  const parsed = JSON.parse((response.text ?? '{}').trim()) as Omit<
    ExamAnalysisOutput,
    'disclaimer'
  >;

  return {
    examType: parsed.examType || 'Exame não especificado',
    extractedSummary: parsed.extractedSummary || '',
    outOfRangeFindings: Array.isArray(parsed.outOfRangeFindings)
      ? parsed.outOfRangeFindings
      : [],
    comparisonNotes: parsed.comparisonNotes || 'Sem comparação disponível.',
    limitations: parsed.limitations || 'Avaliação sujeita à qualidade do arquivo enviado.',
    suggestedEvaluationPoints: Array.isArray(parsed.suggestedEvaluationPoints)
      ? parsed.suggestedEvaluationPoints
      : [],
    disclaimer:
      'Análise auxiliar — NÃO constitui laudo radiológico oficial nem diagnóstico definitivo. Requer revisão e interpretação do profissional responsável.',
  };
}

export interface ConsultationSoapOutput {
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

export async function runConsultationTranscription(input: {
  audioBase64?: string;
  audioMimeType?: string;
  manualTranscript?: string;
}): Promise<ConsultationSoapOutput> {
  const ai = getAiClient();
  let transcriptText = (input.manualTranscript || '').trim();

  if (input.audioBase64 && input.audioMimeType) {
    const transcribeRes = await ai.models.generateContent({
      model: 'gemini-3.5-transcribe',
      contents: {
        parts: [
          {
            inlineData: {
              mimeType: input.audioMimeType,
              data: input.audioBase64,
            },
          },
          {
            text: 'Transcreva fielmente esta consulta clínica em Português (pt-BR), identificando quando possível Médico/Profissional e Paciente. Se algum trecho estiver inaudível ou incerto, marque exatamente como [trecho incerto]. Não invente palavras.',
          },
        ],
      },
    });
    transcriptText = (transcribeRes.text ?? '').trim();
  }

  if (!transcriptText) {
    throw new Error('Nenhum áudio ou transcrição disponível para estruturar.');
  }

  const soapRes = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: `Transcrição literal da consulta:\n\n${transcriptText}`,
    config: {
      systemInstruction:
        'Organize a transcrição da consulta em Português (pt-BR) no formato SOAP e campos do prontuário. REGRAS RÍGIDAS: (1) NUNCA invente ou presuma dados não falados na transcrição; (2) Preencha Exame Físico (objective/physicalExam) SOMENTE com o que foi explicitamente relatado na consulta; caso contrário escreva "Não relatado na gravação"; (3) Liste eventuais trechos incertos em uncertainSegments; (4) Não gere prescrições automáticas sem aprovação.',
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          uncertainSegments: { type: Type.ARRAY, items: { type: Type.STRING } },
          clinicalSummary: { type: Type.STRING },
          chiefComplaint: { type: Type.STRING },
          hpi: { type: Type.STRING },
          physicalExam: { type: Type.STRING },
          diagnosis: { type: Type.STRING },
          carePlan: { type: Type.STRING },
          soap: {
            type: Type.OBJECT,
            properties: {
              subjective: { type: Type.STRING },
              objective: { type: Type.STRING },
              assessment: { type: Type.STRING },
              plan: { type: Type.STRING },
            },
            required: ['subjective', 'objective', 'assessment', 'plan'],
          },
        },
        required: [
          'uncertainSegments',
          'clinicalSummary',
          'chiefComplaint',
          'hpi',
          'physicalExam',
          'diagnosis',
          'carePlan',
          'soap',
        ],
      },
    },
  });

  const parsed = JSON.parse((soapRes.text ?? '{}').trim()) as Omit<
    ConsultationSoapOutput,
    'transcript'
  >;

  return {
    transcript: transcriptText,
    uncertainSegments: Array.isArray(parsed.uncertainSegments) ? parsed.uncertainSegments : [],
    clinicalSummary: parsed.clinicalSummary || '',
    chiefComplaint: parsed.chiefComplaint || '',
    hpi: parsed.hpi || '',
    physicalExam: parsed.physicalExam || 'Não relatado na gravação.',
    diagnosis: parsed.diagnosis || '',
    carePlan: parsed.carePlan || '',
    soap: parsed.soap || {
      subjective: '',
      objective: 'Não relatado na gravação.',
      assessment: '',
      plan: '',
    },
  };
}
