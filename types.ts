import { initializeApp } from 'firebase/app';
import {
  getAuth,
  signInWithPopup,
  GoogleAuthProvider,
  onAuthStateChanged,
  User as FirebaseUser
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

// Reuse firebase instance
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);

const provider = new GoogleAuthProvider();
// Add required Workspace scopes
provider.addScope('https://www.googleapis.com/auth/drive');
provider.addScope('https://www.googleapis.com/auth/spreadsheets');

let isSigningIn = false;
let cachedAccessToken: string | null = null;

// Listen for auth state changes
export const initAuth = (
  onAuthSuccess?: (user: FirebaseUser, token: string) => void,
  onAuthFailure?: () => void
) => {
  return onAuthStateChanged(auth, async (user: FirebaseUser | null) => {
    if (user) {
      if (cachedAccessToken) {
        if (onAuthSuccess) onAuthSuccess(user, cachedAccessToken);
      } else {
        // If logged in but no token in cache, we clear or demand prompt.
        // We will keep it cached until window reload.
        if (onAuthFailure) onAuthFailure();
      }
    } else {
      cachedAccessToken = null;
      if (onAuthFailure) onAuthFailure();
    }
  });
};

// Sign-in pop-up handler
export const googleSignIn = async (): Promise<{ user: FirebaseUser; accessToken: string } | null> => {
  try {
    isSigningIn = true;
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Failed to retrieve OAuth access token from Google.');
    }
    cachedAccessToken = credential.accessToken;
    return { user: result.user, accessToken: cachedAccessToken };
  } catch (error: any) {
    if (error?.code === 'auth/popup-closed-by-user' || String(error?.message || '').toLowerCase().includes('popup-closed-by-user')) {
      console.warn('Workspace login cancelled or closed early by the user.');
    } else {
      console.error('Workspace login failure:', error);
    }
    throw error;
  } finally {
    isSigningIn = false;
  }
};

export const getAccessToken = (): string | null => {
  return cachedAccessToken;
};

export const logoutSession = async () => {
  await auth.signOut();
  cachedAccessToken = null;
};

// --- Google Drive Helper Functions ---

/**
 * Searches or creates a folder on Google Drive
 */
export const getOrCreateFolder = async (folderName: string, parentId?: string): Promise<string> => {
  const token = cachedAccessToken;
  if (!token) throw new Error('Not authenticated with Google Workspace');

  let query = `name = '${folderName.replace(/'/g, "\\'")}' and mimeType = 'application/vnd.google-apps.folder' and trashed = false`;
  if (parentId) {
    query += ` and '${parentId}' in parents`;
  }

  const url = `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(query)}&fields=files(id)`;
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${token}` }
  });
  const data = await res.json();

  if (data.files && data.files.length > 0) {
    return data.files[0].id;
  }

  // Folder doesn't exist, let's create it
  const createUrl = 'https://www.googleapis.com/drive/v3/files';
  const bodyFields: any = {
    name: folderName,
    mimeType: 'application/vnd.google-apps.folder'
  };
  if (parentId) {
    bodyFields.parents = [parentId];
  }

  const createRes = await fetch(createUrl, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(bodyFields)
  });
  const folderData = await createRes.json();
  if (!createRes.ok) {
    throw new Error(folderData.error?.message || 'Failed to create Drive folder');
  }
  return folderData.id;
};

/**
 * Uploads a binary file (Blob/File) to Google Drive Folder
 */
export const uploadFileToFolder = async (
  file: File | Blob,
  fileName: string,
  folderId: string
): Promise<{ id: string; webViewLink: string }> => {
  const token = cachedAccessToken;
  if (!token) throw new Error('Not authenticated with Google Workspace');

  // 1. Create entry metadata first
  const metaUrl = 'https://www.googleapis.com/drive/v3/files';
  const metaRes = await fetch(metaUrl, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      name: fileName,
      parents: [folderId],
      mimeType: file.type || 'application/octet-stream'
    })
  });
  const metaData = await metaRes.json();
  if (!metaRes.ok) {
    throw new Error(metaData.error?.message || 'Failed to create file metadata');
  }
  const fileId = metaData.id;

  // 2. Upload binary payload
  const uploadUrl = `https://www.googleapis.com/upload/drive/v3/files/${fileId}?uploadType=media`;
  const uploadRes = await fetch(uploadUrl, {
    method: 'PATCH',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': file.type || 'application/octet-stream'
    },
    body: file
  });
  const uploadData = await uploadRes.json();
  if (!uploadRes.ok) {
    throw new Error(uploadData.error?.message || 'Failed to stream media payload to Drive');
  }

  // 3. Obtain file fields including webViewLink
  const fieldsUrl = `https://www.googleapis.com/drive/v3/files/${fileId}?fields=id,name,webViewLink`;
  const fieldsRes = await fetch(fieldsUrl, {
    headers: { Authorization: `Bearer ${token}` }
  });
  const fieldsData = await fieldsRes.json();

  return {
    id: fileId,
    webViewLink: fieldsData.webViewLink || `https://drive.google.com/file/d/${fileId}/view`
  };
};

// --- Google Sheets Helper Functions ---

/**
 * Gets or creates the Log/Audit spreadsheet in Drive
 */
export const getOrCreateSpreadsheet = async (parentFolderId: string): Promise<string> => {
  const token = cachedAccessToken;
  if (!token) throw new Error('Not authenticated with Google Workspace');

  const spreadsheetName = 'VAV Student Portfolio CRM Sync Logs';
  const query = `name = '${spreadsheetName}' and mimeType = 'application/vnd.google-apps.spreadsheet' and trashed = false and '${parentFolderId}' in parents`;
  const url = `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(query)}&fields=files(id)`;
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${token}` }
  });
  const data = await res.json();

  if (data.files && data.files.length > 0) {
    return data.files[0].id;
  }

  // Spreadsheet doesn't exist, create it in parent folder
  const createRes = await fetch('https://www.googleapis.com/drive/v3/files', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      name: spreadsheetName,
      mimeType: 'application/vnd.google-apps.spreadsheet',
      parents: [parentFolderId]
    })
  });
  const sheetData = await createRes.json();
  if (!createRes.ok) {
    throw new Error(sheetData.error?.message || 'Failed to create spreadsheet');
  }
  const spreadsheetId = sheetData.id;

  // Initialize the Headers
  const range = 'Sheet1!A1';
  const headers = [
    'Timestamp',
    'Student Email',
    'Student Name',
    'Grade',
    'Section',
    'Action Type',
    'File Name',
    'Google Drive Link',
    'Teacher Review Feedback',
    'Status'
  ];

  await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${range}?valueInputOption=RAW`, {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      range: range,
      majorDimension: 'ROWS',
      values: [headers]
    })
  });

  return spreadsheetId;
};

/**
 * Appends a log row to specified Spreadsheet id
 */
export const appendRowToSpreadsheet = async (
  spreadsheetId: string,
  rowValues: string[]
): Promise<void> => {
  const token = cachedAccessToken;
  if (!token) throw new Error('Not authenticated with Google Workspace');

  const appendUrl = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/Sheet1!A1:append?valueInputOption=USER_ENTERED`;
  const res = await fetch(appendUrl, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      range: 'Sheet1!A1',
      majorDimension: 'ROWS',
      values: [rowValues]
    })
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error?.message || 'Failed to append row to Google Sheets spreadsheet');
  }
};

/**
 * Extract Google Drive folder ID from a folder URL or raw ID
 */
export const extractFolderId = (input: string): string => {
  if (!input) return '';
  const trimmed = input.trim();
  if (trimmed.includes('drive.google.com') && trimmed.includes('/folders/')) {
    const parts = trimmed.split('/folders/');
    if (parts[1]) {
      return parts[1].split(/[?#]/)[0];
    }
  }
  return trimmed;
};

/**
 * Extract Google Sheet spreadsheet ID from a sheet URL or raw ID
 */
export const extractSpreadsheetId = (input: string): string => {
  if (!input) return '';
  const trimmed = input.trim();
  if (trimmed.includes('docs.google.com') && trimmed.includes('/d/')) {
    const parts = trimmed.split('/d/');
    if (parts[1]) {
      return parts[1].split(/[?#/]/)[0];
    }
  }
  return trimmed;
};
