import { 
  fetchPatientsList, 
  fetchPatientDetail, 
  upsertPatient, 
  deletePatientById 
} from '../services/supabaseService.js';

export async function getPatients(req, res) {
  try {
    const { q, limit } = req.query;
    const patients = await fetchPatientsList(q, limit ? parseInt(limit, 10) : 50, {
      db: req.db,
      providerId: req.provider?.id || null
    });
    return res.json({ success: true, patients });
  } catch (error) {
    console.error('Error getPatients:', error);
    return res.status(500).json({ success: false, message: error.message });
  }
}

export async function getPatient(req, res) {
  try {
    const { id } = req.params;
    const patient = await fetchPatientDetail(id, { db: req.db });
    if (!patient) {
      return res.status(404).json({ success: false, message: 'Pasien tidak ditemukan.' });
    }
    return res.json({ success: true, patient });
  } catch (error) {
    console.error('Error getPatient:', error);
    return res.status(500).json({ success: false, message: error.message });
  }
}

export async function savePatient(req, res) {
  try {
    const patientData = req.body;
    if (!patientData.name || patientData.name.trim() === '') {
      return res.status(400).json({ success: false, message: 'Nama pasien wajib diisi.' });
    }
    const saved = await upsertPatient(patientData, {
      db: req.db,
      providerId: req.provider?.id || null
    });
    return res.json({ success: true, patient: saved });
  } catch (error) {
    console.error('Error savePatient:', error);
    return res.status(500).json({ success: false, message: error.message });
  }
}

export async function deletePatient(req, res) {
  try {
    const { id } = req.params;
    await deletePatientById(id, { db: req.db });
    return res.json({ success: true, message: 'Pasien berhasil dihapus.' });
  } catch (error) {
    console.error('Error deletePatient:', error);
    return res.status(500).json({ success: false, message: error.message });
  }
}
