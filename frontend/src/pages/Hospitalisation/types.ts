/** Formes réduites utilisées par les sélecteurs du module. */

export interface PatientResult { _id: string; patientId: string; user: { firstName: string; lastName: string } }
export interface DoctorOption  { _id: string; specialty: string; user: { firstName: string; lastName: string } }
export interface DeptOption    { _id: string; name: string; floor?: string }
