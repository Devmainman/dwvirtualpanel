// Site Settings API: GET/POST /api/admin/settings and POST /api/admin/settings/test-email.
import axios from 'axios';
import { API_BASE_URL } from '../../../api/config';

const auth = (token) => ({ headers: { Authorization: `Bearer ${token}` } });
const message = (error, fallback) => error?.response?.data?.message || (error?.request && !error?.response ? 'Cannot reach the server. Check your connection and try again.' : fallback);

export async function getSettings(token) {
  try {
    const { data } = await axios.get(`${API_BASE_URL}/admin/settings`, auth(token));
    return data.settings;
  } catch (error) {
    throw new Error(message(error, 'Could not load settings'));
  }
}

/**
 * Saves only the fields the page edits. `files` may hold { logo, icon } File objects;
 * with files the request is multipart, otherwise JSON.
 */
export async function saveSettings(fields, files, token) {
  try {
    let body = fields;
    if (files?.logo || files?.icon) {
      body = new FormData();
      for (const [k, v] of Object.entries(fields)) {
        if (v === undefined || v === null) continue;
        body.append(k, typeof v === 'object' ? JSON.stringify(v) : String(v));
      }
      if (files.logo) body.append('logo', files.logo);
      if (files.icon) body.append('icon', files.icon);
    }
    const { data } = await axios.post(`${API_BASE_URL}/admin/settings`, body, auth(token));
    return data.settings;
  } catch (error) {
    throw new Error(message(error, 'Could not save settings'));
  }
}

export async function sendTestEmail(to, token) {
  try {
    const { data } = await axios.post(`${API_BASE_URL}/admin/settings/test-email`, { to }, auth(token));
    return data.message;
  } catch (error) {
    throw new Error(message(error, 'Could not send the test email'));
  }
}
