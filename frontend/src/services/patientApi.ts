import axios from 'axios';

export const PATIENT_TOKEN_KEY = 'mc_patient_token';

export const patientApi = axios.create({
  baseURL: '/api/v1',
  headers: { 'Content-Type': 'application/json' },
});

patientApi.interceptors.request.use(config => {
  const token = localStorage.getItem(PATIENT_TOKEN_KEY);
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});
