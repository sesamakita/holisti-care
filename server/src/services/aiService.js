import OpenAI from 'openai';
import { SYSTEM_ANAMNESIS_PROMPT, SYSTEM_SOAP_PROMPT } from './promptTemplates.js';

/**
 * Membuat instance OpenAI client berdasarkan config request atau env
 */
function getClient(overrideConfig = {}) {
  const baseURL = overrideConfig.providerBaseUrl || process.env.AI_BASE_URL || 'https://generativelanguage.googleapis.com/v1beta/openai/';
  const apiKey = overrideConfig.apiKey || process.env.AI_API_KEY;

  if (!apiKey) {
    throw new Error('API Key belum diisi. Masukkan API Key di pengaturan aplikasi (Settings) atau file .env server.');
  }

  return new OpenAI({
    baseURL: baseURL.trim().replace(/\/+$/, '') + (baseURL.endsWith('/v1') || baseURL.endsWith('/openai') || baseURL.endsWith('/v1beta/openai') ? '' : ''),
    apiKey: apiKey.trim(),
  });
}

function cleanJsonResponse(rawText) {
  let cleaned = rawText.trim();
  // Hapus markdown code block jika ada
  if (cleaned.startsWith('```json')) {
    cleaned = cleaned.replace(/^```json\s*/i, '').replace(/```\s*$/i, '');
  } else if (cleaned.startsWith('```')) {
    cleaned = cleaned.replace(/^```\s*/i, '').replace(/```\s*$/i, '');
  }
  return cleaned.trim();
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
export async function processAnamnesisTurn({ conversationHistory, patientResponse, patientProfile, vitalSigns, overrideConfig = {} }) {
  const client = getClient(overrideConfig);
  const model = overrideConfig.model || process.env.AI_MODEL || 'gemini-2.5-flash';

  const contextText = buildClinicalContextText(patientProfile, vitalSigns);

  const messages = [
    { 
      role: 'system', 
      content: contextText ? `${SYSTEM_ANAMNESIS_PROMPT}\n\n${contextText}` : SYSTEM_ANAMNESIS_PROMPT 
    },
    ...conversationHistory.map((msg) => ({
      role: msg.role,
      content: typeof msg.content === 'string' ? msg.content : JSON.stringify(msg.content)
    })),
    {
      role: 'user',
      content: `Jawaban/Keluhan Pasien Terkini: "${patientResponse}"\n\nAnalisis respon ini bersama profil pasien & tensi awal, perbarui status klinis & probabilitas diferensial diagnosis, dan ajukan TEPAT 1 pertanyaan lanjutan berikutnya. Keluarkan dalam format JSON sesuai spesifikasi.`
    }
  ];

  const response = await client.chat.completions.create({
    model: model,
    messages: messages,
    temperature: 0.2, // Rendah untuk konsistensi & penalaran medis terarah
    response_format: { type: 'json_object' }
  });

  const rawContent = response.choices[0]?.message?.content || '{}';
  const parsed = JSON.parse(cleanJsonResponse(rawContent));
  return parsed;
}

/**
 * Menghasilkan Resume Medis lengkap (format SOAP)
 */
export async function generateSoapReport({ conversationHistory, patientProfile, vitalSigns, overrideConfig = {} }) {
  const client = getClient(overrideConfig);
  const model = overrideConfig.model || process.env.AI_MODEL || 'gemini-2.5-flash';

  const contextText = buildClinicalContextText(patientProfile, vitalSigns);

  const messages = [
    { 
      role: 'system', 
      content: contextText ? `${SYSTEM_SOAP_PROMPT}\n\n${contextText}` : SYSTEM_SOAP_PROMPT 
    },
    {
      role: 'user',
      content: `Berikut adalah seluruh transkrip wawancara anamnesis dokter-pasien:\n\n${JSON.stringify(conversationHistory, null, 2)}\n\nBuatlah Rekam Medis Resume Klinis dalam format SOAP sesuai format JSON yang telah ditentukan. Pada bagian [O] Objective, masukkan tanda-tanda vital yang telah terverifikasi di atas.`
    }
  ];

  const response = await client.chat.completions.create({
    model: model,
    messages: messages,
    temperature: 0.2,
    response_format: { type: 'json_object' }
  });

  const rawContent = response.choices[0]?.message?.content || '{}';
  return JSON.parse(cleanJsonResponse(rawContent));
}
