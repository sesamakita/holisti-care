import OpenAI from 'openai';
import { SYSTEM_ANAMNESIS_PROMPT, buildSoapPrompt } from './promptTemplates.js';

/**
 * Membuat instance OpenAI client murni dari environment variable server (Vercel / .env admin)
 */
function getClient() {
  const baseURL = process.env.AI_BASE_URL || 'https://generativelanguage.googleapis.com/v1beta/openai/';
  const apiKey = process.env.AI_API_KEY || process.env.GEMINI_API_KEY || process.env.OPENAI_API_KEY;

  if (!apiKey) {
    throw new Error('Layanan AI belum dikonfigurasi pada server (AI_API_KEY belum tersedia di environment).');
  }

  return new OpenAI({
    baseURL: baseURL.trim().replace(/\/+$/, ''),
    apiKey: apiKey.trim(),
  });
}

function cleanJsonResponse(rawText) {
  let cleaned = String(rawText || '').trim();
  // Hapus markdown code block jika ada
  if (cleaned.startsWith('```json')) {
    cleaned = cleaned.replace(/^```json\s*/i, '').replace(/```\s*$/i, '');
  } else if (cleaned.startsWith('```')) {
    cleaned = cleaned.replace(/^```\s*/i, '').replace(/```\s*$/i, '');
  }
  cleaned = cleaned.trim();

  // Ambil blok objek JSON terluar bila ada teks pengantar/penutup di luar kurung kurawal
  const firstBrace = cleaned.indexOf('{');
  const lastBrace = cleaned.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    cleaned = cleaned.slice(firstBrace, lastBrace + 1);
  }
  return cleaned;
}

/**
 * Mengurai output JSON dari LLM secara defensif (menangani newline/kontrol karakter tidak ter-escape di dalam string)
 */
export function parseAiJsonResponse(rawText) {
  const cleaned = cleanJsonResponse(rawText);
  try {
    return JSON.parse(cleaned);
  } catch (firstErr) {
    // Escaping raw control characters (newline, tab, cr) yang muncul di dalam string JSON
    let inString = false;
    let escaped = false;
    let sanitized = '';
    for (let i = 0; i < cleaned.length; i += 1) {
      const ch = cleaned[i];
      if (escaped) {
        sanitized += ch;
        escaped = false;
        continue;
      }
      if (ch === '\\') {
        sanitized += ch;
        escaped = true;
        continue;
      }
      if (ch === '"') {
        inString = !inString;
        sanitized += ch;
        continue;
      }
      if (inString) {
        if (ch === '\n') {
          sanitized += '\\n';
          continue;
        }
        if (ch === '\r') {
          sanitized += '\\r';
          continue;
        }
        if (ch === '\t') {
          sanitized += '\\t';
          continue;
        }
      }
      sanitized += ch;
    }

    try {
      return JSON.parse(sanitized);
    } catch {
      throw firstErr;
    }
  }
}

async function requestJsonCompletion(client, { model, messages, maxTokens, temperature = 0.2 }) {
  const attempt = async (tokens, extraReminder = null) => {
    const finalMessages = extraReminder
      ? [...messages, { role: 'user', content: extraReminder }]
      : messages;
    const response = await client.chat.completions.create({
      model,
      messages: finalMessages,
      temperature,
      max_tokens: tokens,
      response_format: { type: 'json_object' }
    });
    const choice = response.choices[0];
    const rawContent = choice?.message?.content || '{}';
    return {
      rawContent,
      finishReason: choice?.finish_reason || null
    };
  };

  const first = await attempt(maxTokens);
  try {
    return parseAiJsonResponse(first.rawContent);
  } catch (err) {
    // Jika terpotong (finish_reason === 'length') atau JSON rusak, ulangi sekali dengan batas token lebih longgar
    const retryTokens = Math.max(maxTokens * 2, 4096);
    const second = await attempt(
      retryTokens,
      'PERBAIKAN FORMAT: Respons sebelumnya terpotong atau bukan JSON valid. Keluarkan ulang JSON lengkap, ringkas, valid, tanpa markdown, dan tanpa baris baru mentah di dalam string.'
    );
    return parseAiJsonResponse(second.rawContent);
  }
}

function buildClinicalContextText(patientProfile, vitalSigns) {
  if (!patientProfile && !vitalSigns) return '';
  return `
[DATA TRIASE & PROFIL AWAL PASIEN]:
- Nama Pasien: ${patientProfile?.name || 'Pasien'}
- Usia & Jenis Kelamin: ${patientProfile?.age ? `${patientProfile.age} tahun` : '-'} (${patientProfile?.gender === 'L' ? 'Laki-laki' : patientProfile?.gender === 'P' ? 'Perempuan' : '-'})
- Pekerjaan: ${patientProfile?.occupation || 'Umum'} (Pertimbangkan faktor ergonomi kerja, posisi tubuh, dan paparan)
- Tanda Vital Hari Ini: Tensi: ${vitalSigns?.systolic || '-'}/${vitalSigns?.diastolic || '-'} mmHg | Nadi: ${vitalSigns?.heartRate || '-'} bpm | Suhu: ${vitalSigns?.temperature || '-'} °C
- Riwayat Penyakit: ${patientProfile?.chronic_conditions || patientProfile?.chronicConditions || 'Tidak ada catatan'}
- Riwayat Alergi: ${patientProfile?.allergies || 'Tidak ada riwayat alergi'}
*CATATAN KLINIS: Jangan tanyakan ulang nama, usia, pekerjaan, atau tensi karena sudah tertera di atas. Gunakan data ini untuk mempersempit diagnosis dan menyesuaikan terapi!*
  `.trim();
}

/**
 * Memproses 1 giliran anamnesis (evaluasi input pasien dan hasilkan 1 pertanyaan terarah berikutnya)
 */
export async function processAnamnesisTurn({ conversationHistory, patientResponse, patientProfile, vitalSigns }) {
  const client = getClient();
  const model = process.env.AI_MODEL || 'gemini-2.5-flash';

  const contextText = buildClinicalContextText(patientProfile, vitalSigns);
  const recentHistory =
    conversationHistory.length > 12
      ? [conversationHistory[0], ...conversationHistory.slice(-11)]
      : conversationHistory;

  const messages = [
    { 
      role: 'system', 
      content: contextText ? `${SYSTEM_ANAMNESIS_PROMPT}\n\n${contextText}` : SYSTEM_ANAMNESIS_PROMPT 
    },
    ...recentHistory.map((msg) => ({
      role: msg.role,
      content: typeof msg.content === 'string' ? msg.content : JSON.stringify(msg.content)
    })),
    {
      role: 'user',
      content: `Jawaban/Keluhan Pasien Terkini: "${patientResponse}"\n\nAnalisis respon ini bersama profil pasien & tensi awal, perbarui status klinis & probabilitas diferensial diagnosis, dan ajukan TEPAT 1 pertanyaan lanjutan berikutnya. Keluarkan dalam format JSON sesuai spesifikasi.`
    }
  ];

  return requestJsonCompletion(client, {
    model,
    messages,
    temperature: 0.2,
    maxTokens: 2500
  });
}

/**
 * Menghasilkan Resume Medis lengkap (format SOAP adaptif atau integratif 4 pilar)
 */
export async function generateSoapReport({
  conversationHistory,
  patientProfile,
  vitalSigns,
  providerKind = null,
  therapyMode = 'adaptive'
}) {
  const client = getClient();
  const model = process.env.AI_MODEL || 'gemini-2.5-flash';

  const contextText = buildClinicalContextText(patientProfile, vitalSigns);
  const promptBody = buildSoapPrompt({ providerKind, therapyMode });
  const systemPrompt = [promptBody, contextText].filter(Boolean).join('\n\n');

  const messages = [
    {
      role: 'system',
      content: systemPrompt
    },
    {
      role: 'user',
      content: `Berikut adalah seluruh transkrip wawancara anamnesis dokter-pasien:\n\n${JSON.stringify(conversationHistory, null, 2)}\n\nBuatlah Rekam Medis Resume Klinis dalam format SOAP sesuai format JSON yang telah ditentukan. Pada bagian [O] Objective, masukkan tanda-tanda vital yang telah terverifikasi di atas.`
    }
  ];

  return requestJsonCompletion(client, {
    model,
    messages,
    temperature: 0.2,
    maxTokens: therapyMode === 'integrative' ? 4500 : 3500
  });
}
