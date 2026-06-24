/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import express from 'express';
import path from 'path';
import fs from 'fs';
import multer from 'multer';
import { createServer as createViteServer } from 'vite';
import { User, AcademicRecord, UploadedFile, SheetLog } from './src/types.js';

const DATA_DIR = path.join(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'db.json');
const UPLOAD_DIR = path.join(process.cwd(), 'public', 'uploads');

// Ensure directories exist
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}
if (!fs.existsSync(UPLOAD_DIR)) {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

// Multer configured for real uploaded files
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, UPLOAD_DIR);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1e9);
    cb(null, uniqueSuffix + path.extname(file.originalname));
  },
});
const upload = multer({ storage });

interface DB {
  users: User[];
  portfolios: AcademicRecord[];
  logs: SheetLog[];
  googleDriveSettings: {
    syncEnabled: boolean;
    folderId: string;
    targetEmail: string;
    sheetUrl: string;
    apiKey: string;
    appsScriptUrl?: string;
    accessToken?: string;
  };
  preApprovedEmails?: { email: string; role: 'student' | 'teacher'; status?: 'Pending' | 'Registered' }[];
  downloadHistory?: {
    id: string;
    studentId: string;
    timestamp: string;
    grade: '3' | '4' | '5';
    fileName: string;
    portfolioSnapshot: AcademicRecord;
  }[];
}

const DEFAULT_USERS: User[] = [
  {
    id: 'r.sonaa@vavschool.in',
    email: 'r.sonaa@vavschool.in',
    name: 'r.sonaa (Super Admin)',
    role: 'admin',
    password: 'vavadminpassword',
    status: 'active',
    createdAt: new Date().toISOString(),
  }
];

const DEFAULT_PORTFOLIOS: AcademicRecord[] = [];

// Helper to extract Spreadsheet ID
function extractSpreadsheetId(sheetUrl: string): string {
  if (!sheetUrl) return '';
  const trimmed = sheetUrl.trim();
  if (trimmed.includes('docs.google.com') && trimmed.includes('/d/')) {
    const parts = trimmed.split('/d/');
    if (parts[1]) {
      return parts[1].split(/[?#/]/)[0];
    }
  }
  return trimmed;
}

// Helper to map and normalize any category key or uploadType to the exact student portal pages
function mapToStudentPortalCategory(category: string): string {
  const norm = (category || '').toLowerCase().trim();
  if (norm.includes('profile') || norm.includes('aboutme') || norm.includes('about me') || norm.includes('studentphoto') || norm.includes('homeaddress') || norm.includes('father') || norm.includes('mother')) {
    return 'About Me';
  }
  if (norm.includes('family') || norm.includes('myfamily') || norm.includes('my family') || norm.includes('familyphoto')) {
    return 'My Family';
  }
  if (norm.includes('favorite') || norm.includes('my favorites') || norm.includes('myfavorites') || norm.includes('creative') || norm.includes('artwork') || norm.includes('hobbies')) {
    return 'My Favorites';
  }
  if (norm.includes('goals') || norm.includes('goals & habits') || norm.includes('goalshabits') || norm.includes('goal') || norm.includes('habit')) {
    return 'Goals & Habits';
  }
  if (norm.includes('achievement') || norm.includes('my achievements') || norm.includes('myachievements') || norm.includes('certificate') || norm.includes('academicachievementslist') || norm.includes('coscholasticachievementslist')) {
    return 'My Achievements';
  }
  if (norm.includes('reflection') || norm.includes('my reflections') || norm.includes('myreflections') || norm.includes('hardatfirst') || norm.includes('strategyused') || norm.includes('feelaboutitnow')) {
    return 'My Reflections';
  }
  if (norm.includes('review') || norm.includes('end of term review') || norm.includes('endoftermreview') || norm.includes('proudestachievement') || norm.includes('taughtsomeoneelse') || norm.includes('biggestsurprise') || norm.includes('feedback')) {
    return 'End of Term Review';
  }
  return 'About Me';
}

// Helper to generate password of format: VAV + [roll number's last 4 digits]
function generateStudentPassword(rollNumber: string | undefined): string {
  const cleanRoll = rollNumber ? String(rollNumber).trim().replace(/\D/g, '') : '';
  const rollSuffix = cleanRoll ? cleanRoll.slice(-4).padStart(4, '0') : Math.floor(1000 + Math.random() * 9000).toString();
  return `VAV${rollSuffix}`;
}

// REST helper to upload file to Google Drive directory
async function uploadFileToGoogleDrive(
  fileName: string,
  fileBuffer: Buffer,
  mimeType: string,
  folderId: string,
  accessToken: string
): Promise<string | null> {
  try {
    const metaUrl = 'https://www.googleapis.com/drive/v3/files';
    const metaRes = await fetch(metaUrl, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        name: fileName,
        parents: [folderId],
        mimeType: mimeType || 'application/octet-stream'
      })
    });
    const metaData: any = await metaRes.json();
    if (!metaRes.ok) {
      console.error('[Google Drive Background Error] Metadata Response:', metaData);
      return null;
    }
    const fileId = metaData.id;

    // Upload payload
    const uploadUrl = `https://www.googleapis.com/upload/drive/v3/files/${fileId}?uploadType=media`;
    const uploadRes = await fetch(uploadUrl, {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': mimeType || 'application/octet-stream'
      },
      body: fileBuffer
    });
    if (!uploadRes.ok) {
      const errBody: any = await uploadRes.json();
      console.error('[Google Drive Background Error] Payload Response:', errBody);
      return null;
    }

    return `https://drive.google.com/file/d/${fileId}/view`;
  } catch (err) {
    console.error('[Google Drive Background Sync Failed]:', err);
    return null;
  }
}

// REST helper to append logs to spreadsheet
async function appendRowToGoogleSpreadsheet(
  spreadsheetId: string,
  rowValues: string[],
  accessToken: string
): Promise<boolean> {
  try {
    const appendUrl = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/Sheet1!A1:append?valueInputOption=USER_ENTERED`;
    const res = await fetch(appendUrl, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        range: 'Sheet1!A1',
        majorDimension: 'ROWS',
        values: [rowValues]
      })
    });
    const data: any = await res.json();
    if (!res.ok) {
      console.error('[Google Sheets Background Error]:', data);
      return false;
    }
    return true;
  } catch (err) {
    console.error('[Google Sheets Background Sync Failed]:', err);
    return false;
  }
}

// General background CRM action log sync tool
async function logToGoogleWorkspace(
  studentEmail: string,
  studentName: string,
  grade: string,
  section: string,
  actionType: string,
  fileName: string = '',
  fileUrl: string = '',
  teacherComments: string = '',
  status: string = 'pending'
) {
  const dbInstance = loadDB();
  const settings = dbInstance.googleDriveSettings;
  if (!settings || !settings.syncEnabled || !settings.accessToken) {
    console.log('[Google Sync] Paused or accessToken not authenticated currently.');
    return;
  }

  const timestamp = new Date().toISOString();
  const spreadsheetId = extractSpreadsheetId(settings.sheetUrl);

  const rowValues = [
    timestamp,
    studentEmail,
    studentName,
    grade,
    section,
    actionType,
    fileName,
    fileUrl,
    teacherComments,
    status
  ];

  if (spreadsheetId) {
    console.log(`[Google Sync] Syncing row 24x7 to Spreadsheet (${spreadsheetId}) for ${studentEmail}...`);
    await appendRowToGoogleSpreadsheet(spreadsheetId, rowValues, settings.accessToken);
  }
}

// Load Database
function loadDB(): DB {
  let db: DB;
  const initialPreApproved = [
    { email: 'student1@vavschool.in', role: 'student' as const },
    { email: 'student@vavschool.in', role: 'student' as const },
    { email: 'student.aarav@vavschool.in', role: 'student' as const },
    { email: 'student2@vavschool.in', role: 'student' as const },
    { email: 'student3@vavschool.in', role: 'student' as const },
    { email: 'student4@vavschool.in', role: 'student' as const },
    { email: 'student5@vavschool.in', role: 'student' as const },
    { email: 'teacher@vavschool.in', role: 'teacher' as const },
    { email: 'teacher1@vavschool.in', role: 'teacher' as const },
    { email: 'teacher2@vavschool.in', role: 'teacher' as const },
    { email: 'j.raddhika@vavschool.in', role: 'teacher' as const }
  ];

  if (!fs.existsSync(DB_FILE)) {
    db = {
      users: DEFAULT_USERS,
      portfolios: DEFAULT_PORTFOLIOS,
      logs: [
        {
          id: 'log-1',
          timestamp: new Date().toISOString(),
          studentId: 'student.aarav@vavschool.in',
          studentName: 'Aarav Sharma',
          grade: '3',
          section: 'A',
          uploadType: 'worksheet',
          fileUrl: '/uploads/sample_worksheet.pdf',
          teacherComments: 'Outstanding logic, Aarav!',
          status: 'approved',
        },
      ],
      googleDriveSettings: {
        syncEnabled: true,
        folderId: 'vv-sh-crm-g345-portfolio-root-sona',
        targetEmail: 'r.sonaa@vavschool.in',
        sheetUrl: 'https://docs.google.com/spreadsheets/d/1vav-school-portfolio-crm-sheet/edit',
        apiKey: 'AIzaSyVAVSchoolCRMADKey-949281',
        appsScriptUrl: '',
        accessToken: '',
      },
      preApprovedEmails: initialPreApproved,
    };
    saveDB(db);
    return db;
  }
  try {
    const raw = fs.readFileSync(DB_FILE, 'utf8');
    db = JSON.parse(raw);
  } catch (err) {
    console.error('Error loading DB file, rebuilding: ', err);
    db = {
      users: DEFAULT_USERS,
      portfolios: DEFAULT_PORTFOLIOS,
      logs: [],
      googleDriveSettings: {
        syncEnabled: true,
        folderId: 'vv-sh-crm-g345-portfolio-root-sona',
        targetEmail: 'r.sonaa@vavschool.in',
        sheetUrl: 'https://docs.google.com/spreadsheets/d/1vav-school-portfolio-crm-sheet/edit',
        apiKey: 'AIzaSyVAVSchoolCRMADKey-949281',
        appsScriptUrl: '',
        accessToken: '',
      },
      preApprovedEmails: initialPreApproved,
    };
    saveDB(db);
    return db;
  }

  // Ensure preApprovedEmails exists and contains all initial pre-approved emails
  if (!db.preApprovedEmails) {
    db.preApprovedEmails = initialPreApproved;
    saveDB(db);
  } else {
    let updated = false;
    for (const item of initialPreApproved) {
      if (!db.preApprovedEmails.some((p) => p.email.toLowerCase() === item.email.toLowerCase())) {
        db.preApprovedEmails.push(item);
        updated = true;
      }
    }
    if (updated) {
      saveDB(db);
    }
  }
  // Ensure default structure
  if (!db.googleDriveSettings) {
    db.googleDriveSettings = {
      syncEnabled: true,
      folderId: 'vv-sh-crm-g345-portfolio-root-sona',
      targetEmail: 'r.sonaa@vavschool.in',
      sheetUrl: 'https://docs.google.com/spreadsheets/d/1vav-school-portfolio-crm-sheet/edit',
      apiKey: 'AIzaSyVAVSchoolCRMADKey-949281',
      appsScriptUrl: '',
      accessToken: '',
    };
    saveDB(db);
  }
  return db;
}

function saveDB(db: DB) {
  fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2), 'utf8');
}

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json({ limit: '50mb' }));
  app.use(express.urlencoded({ limit: '50mb', extended: true }));

  // Log and request handler proxy
  app.use((req, res, next) => {
    next();
  });

  // Serve static files inside upload folder
  app.use('/uploads', express.static(UPLOAD_DIR));

  // --- API ROUTES ---

  // Auth: Google Sign-In Only Gateway
  app.post('/api/auth/google-login', async (req, res) => {
    const { email, name, avatarUrl } = req.body;
    if (!email) {
      res.status(400).json({ error: 'Email is required from Google Identity Service.', errorType: 'VALIDATION_ERROR' });
      return;
    }

    const trimmedEmail = email.trim().toLowerCase();

    // 1. Domain Restriction Check
    if (!trimmedEmail.endsWith('@vavschool.in')) {
      res.status(403).json({
        error: 'Access Denied. Only authorized VAV International School accounts can access this portal.',
        errorType: 'DOMAIN_RESTRICTED'
      });
      return;
    }

    const dbInstance = loadDB();

    // 2. Search Admin Console Database

    // Check existing registered users list
    let user = dbInstance.users.find((u) => u.email.toLowerCase() === trimmedEmail);

    if (user) {
      if (user.status === 'disabled') {
        res.status(403).json({
          error: 'Your account has been deactivated. Please contact administration.',
          errorType: 'DEACTIVATED'
        });
        return;
      }
      
      // Update avatarUrl on-the-fly if provided
      if (avatarUrl && !user.avatarUrl) {
        user.avatarUrl = avatarUrl;
        saveDB(dbInstance);
      }

      const { password: _, ...safeUser } = user;
      res.json({ user: safeUser });
      return;
    }

    // Check pre-approved emails inside the Admin Console directory
    const preApproved = (dbInstance.preApprovedEmails || []).find(
      (p) => p.email.toLowerCase() === trimmedEmail
    );

    if (preApproved) {
      // Create registered user record on the fly
      const assignedRole = preApproved.role || 'student';
      const isStudent = assignedRole === 'student';

      const newUser: User = {
        id: trimmedEmail,
        email: trimmedEmail,
        name: name || trimmedEmail.split('@')[0],
        role: assignedRole,
        grade: isStudent ? '3' : undefined,
        section: isStudent ? 'Sirius' : undefined,
        rollNumber: isStudent ? 'VAV' + Math.floor(1000000 + Math.random() * 9000000) : undefined,
        status: 'active',
        createdAt: new Date().toISOString(),
        avatarUrl: avatarUrl || undefined,
      };

      if (assignedRole === 'teacher') {
        newUser.classes = [{ grade: '3', section: 'Sirius' }];
      }

      dbInstance.users.push(newUser);

      // Mark status as Registered in pre-approval console
      const idx = dbInstance.preApprovedEmails.findIndex(
        (p) => p.email.toLowerCase() === trimmedEmail
      );
      if (idx !== -1) {
        dbInstance.preApprovedEmails[idx].status = 'Registered';
      }

      // If Student, automatically pre-allocate portfolios for grades 3, 4, and 5
      if (isStudent) {
        for (const g of ['3', '4', '5'] as const) {
          const portId = `${trimmedEmail.split('@')[0]}-g${g}`;
          if (!dbInstance.portfolios.some((p) => p.id === portId)) {
            dbInstance.portfolios.push({
              id: portId,
              studentId: trimmedEmail,
              studentName: newUser.name,
              grade: g,
              section: 'Sirius',
              academicYear: '2026-2027',
              bestWorkFiles: [],
              creativeFiles: [],
              achievementFiles: [],
              approvedByTeacher: false,
            });
          }
        }
      }

      saveDB(dbInstance);

      // Async sheets tracking
      logToGoogleWorkspace(
        trimmedEmail,
        newUser.name,
        assignedRole === 'student' ? 'Grade 3' : 'Teacher',
        assignedRole === 'student' ? 'Sirius' : 'Sirius',
        'Google Auth Auto-Registration',
        '',
        '',
        'Registered automatically via Google Auth matching console approved list',
        'active'
      ).catch((err) => console.error('Workspace tracking error on auto-reg:', err));

      const { password: _, ...safeUser } = newUser;
      res.json({ user: safeUser });
      return;
    }

    // 3. Query Google Apps Script Web App API (if configured in settings)
    const settings = dbInstance.googleDriveSettings;
    if (settings && settings.appsScriptUrl) {
      console.log(`[Google Login] Querying remote Google Apps Script Console directory for ${trimmedEmail}...`);
      try {
        const gasUrl = `${settings.appsScriptUrl}?action=getUser&email=${encodeURIComponent(trimmedEmail)}`;
        const gasRes = await fetch(gasUrl);
        if (gasRes.ok) {
          const gasData = await gasRes.json();
          // Expects { exists: true, role: 'student'|'teacher'|'admin', name: '...', grade: '3', section: 'Sirius' }
          if (gasData && gasData.exists) {
            console.log(`[Google Login] Remote user located via Apps Script Web App:`, gasData);
            const assignedRole = (gasData.role || 'student').toLowerCase() as 'student' | 'teacher' | 'admin';
            const isStudent = assignedRole === 'student';

            const newUser: User = {
              id: trimmedEmail,
              email: trimmedEmail,
              name: gasData.name || trimmedEmail.split('@')[0],
              role: assignedRole,
              grade: isStudent ? (gasData.grade || '3') : undefined,
              section: isStudent ? (gasData.section || 'Sirius') : undefined,
              rollNumber: isStudent ? (gasData.rollNumber || 'VAV' + Math.floor(1000000 + Math.random() * 9000000)) : undefined,
              status: 'active',
              createdAt: new Date().toISOString(),
              avatarUrl: avatarUrl || undefined,
            };

            if (assignedRole === 'teacher') {
              newUser.classes = gasData.classes || [{ grade: gasData.grade || '3', section: gasData.section || 'Sirius' }];
            }

            dbInstance.users.push(newUser);

            // Also synchronize in preapproved list dynamically
            if (!dbInstance.preApprovedEmails) {
              dbInstance.preApprovedEmails = [];
            }
            dbInstance.preApprovedEmails.push({
              email: trimmedEmail,
              role: assignedRole === 'admin' ? 'teacher' : assignedRole as any,
              status: 'Registered'
            });

            if (isStudent) {
              for (const g of ['3', '4', '5'] as const) {
                const portId = `${trimmedEmail.split('@')[0]}-g${g}`;
                if (!dbInstance.portfolios.some((p) => p.id === portId)) {
                  dbInstance.portfolios.push({
                    id: portId,
                    studentId: trimmedEmail,
                    studentName: newUser.name,
                    grade: g,
                    section: newUser.section || 'Sirius',
                    academicYear: '2026-2027',
                    bestWorkFiles: [],
                    creativeFiles: [],
                    achievementFiles: [],
                    approvedByTeacher: false,
                  });
                }
              }
            }

            saveDB(dbInstance);

            const { password: _, ...safeUser } = newUser;
            res.json({ user: safeUser });
            return;
          }
        }
      } catch (err) {
        console.error('[Google Login] Direct connection error querying Apps Script API:', err);
      }
    }

    // 4. Record not found
    res.status(404).json({
      error: 'Your account has not been registered by the school administration. Please contact the administrator.',
      errorType: 'NOT_REGISTERED'
    });
  });

  // Auth: Login
  app.post('/api/auth/login', (req, res) => {
    const { loginId, password } = req.body;
    if (!loginId || !password) {
       res.status(400).json({ error: 'Email/Roll Number and Password are required.' });
       return;
    }

    const trimmedLogin = loginId.trim().toLowerCase();
    const dbInstance = loadDB();

    // Check if real student or teacher/admin by email or rollNumber
    const user = dbInstance.users.find(
      (u) =>
        u.email.toLowerCase() === trimmedLogin ||
        (u.rollNumber && u.rollNumber.toLowerCase() === trimmedLogin)
    );

    if (!user) {
       res.status(401).json({ error: 'Account does not exist.' });
       return;
    }

    if (user.status === 'disabled') {
       res.status(403).json({ error: 'Your account has been deactivated. Please contact administration.' });
       return;
    }

    // Verify Password
    if (user.password !== password) {
       res.status(401).json({ error: 'Incorrect password.' });
       return;
    }

    const { password: _, ...safeUser } = user;
     res.json({ user: safeUser });
  });

  // Auth: Register Admin
  app.post('/api/auth/register-admin', (req, res) => {
    const { email, name, password } = req.body;
    if (!email || !name || !password) {
       res.status(400).json({ error: 'All fields (Email, Name, Password) are required.' });
       return;
    }

    const trimmedEmail = email.trim().toLowerCase();
    
    // Strict school domain check to keep workspace integrity
    if (!trimmedEmail.endsWith('@vavschool.in')) {
       res.status(400).json({ error: 'Identity Violation: Only official school emails ending with @vavschool.in are allowed.' });
       return;
    }

    const dbInstance = loadDB();
    if (dbInstance.users.some((u) => u.email.toLowerCase() === trimmedEmail)) {
       res.status(400).json({ error: 'An account with this email address already exists.' });
       return;
    }

    const newUser: User = {
      id: trimmedEmail,
      email: trimmedEmail,
      name,
      role: 'admin',
      password,
      status: 'active',
      createdAt: new Date().toISOString(),
    };

    dbInstance.users.push(newUser);
    saveDB(dbInstance);

    const { password: _, ...safeUser } = newUser;
    res.json({ success: true, user: safeUser });
  });

  // Auth: Register Student
  app.post('/api/auth/register-student', (req, res) => {
    const { email, name, password, grade, section, rollNumber } = req.body;
    if (!email || !name || !password || !grade || !section || !rollNumber) {
      res.status(400).json({ error: 'All fields (Email, Name, Password, Grade, Section, Roll Number) are required.' });
      return;
    }

    const trimmedEmail = email.trim().toLowerCase();
    
    // Validate email format
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(trimmedEmail)) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }

    const dbInstance = loadDB();

    const inUsers = dbInstance.users.some(
      (u) => u.email.toLowerCase() === trimmedEmail && u.role === 'student'
    );

    if (inUsers) {
      res.status(400).json({ error: 'Account already exists. Please log in.' });
      return;
    }

    const newUser: User = {
      id: trimmedEmail,
      email: trimmedEmail,
      name,
      role: 'student',
      password,
      grade: grade as any,
      section,
      rollNumber,
      status: 'active',
      createdAt: new Date().toISOString(),
    };

    // Automatically sync registration status in the pre-approval list
    if (!dbInstance.preApprovedEmails) {
      dbInstance.preApprovedEmails = [];
    }
    const preApprovedIndex = dbInstance.preApprovedEmails.findIndex(
      (p) => p.email.toLowerCase() === trimmedEmail && p.role === 'student'
    );
    if (preApprovedIndex !== -1) {
      dbInstance.preApprovedEmails[preApprovedIndex].status = 'Registered';
    } else {
      dbInstance.preApprovedEmails.push({
        email: trimmedEmail,
        role: 'student',
        status: 'Registered',
      });
    }

    dbInstance.users.push(newUser);

    // Auto-create initial blank portfolio documents for Grade 3, 4, 5
    for (const g of ['3', '4', '5'] as const) {
      const portId = `${trimmedEmail.split('@')[0]}-g${g}`;
      if (!dbInstance.portfolios.some((p) => p.id === portId)) {
        dbInstance.portfolios.push({
          id: portId,
          studentId: trimmedEmail,
          studentName: name,
          grade: g,
          section: section,
          academicYear: '2026-2027',
          bestWorkFiles: [],
          creativeFiles: [],
          achievementFiles: [],
          approvedByTeacher: false,
        });
      }
    }

    saveDB(dbInstance);

    // Sync to centralized Google spreadsheet in background 24x7
    logToGoogleWorkspace(
      trimmedEmail,
      name,
      grade,
      section,
      'Student Self-Registration',
      '',
      '',
      'Successfully self-registered',
      'registered'
    ).catch((err) => console.error('Error on register logging:', err));

    const { password: _, ...safeUser } = newUser;
    res.json({ success: true, user: safeUser });
  });

  // Auth: Register Teacher
  app.post('/api/auth/register-teacher', (req, res) => {
    const { email, name, password, classes } = req.body;
    if (!email || !name || !password || !classes || !Array.isArray(classes)) {
      res.status(400).json({ error: 'All fields (Email, Name, Password, Guided Classes) are required.' });
      return;
    }

    const trimmedEmail = email.trim().toLowerCase();

    if (!trimmedEmail.endsWith('@vavschool.in')) {
      res.status(400).json({ error: 'Identity Violation: Only official school emails ending with @vavschool.in are allowed.' });
      return;
    }

    const dbInstance = loadDB();

    // Verify email is pre-approved / registered inside the Admin Console directory
    const inPreApproved = (dbInstance.preApprovedEmails || []).some(
      (p) => p.email.toLowerCase() === trimmedEmail && p.role === 'teacher'
    );
    const inUsers = dbInstance.users.some(
      (u) => u.email.toLowerCase() === trimmedEmail && u.role === 'teacher'
    );

    if (!inPreApproved && !inUsers) {
      res.status(400).json({ error: 'Email ID not found. Contact the school administration.' });
      return;
    }

    if (inUsers) {
      res.status(400).json({ error: 'Account already exists. Please log in.' });
      return;
    }

    const newUser: User = {
      id: trimmedEmail,
      email: trimmedEmail,
      name,
      role: 'teacher',
      password,
      classes,
      status: 'active',
      createdAt: new Date().toISOString(),
    };

    // Update registration status in admin list if applicable
    const preApprovedIndex = (dbInstance.preApprovedEmails || []).findIndex(
      (p) => p.email.toLowerCase() === trimmedEmail && p.role === 'teacher'
    );
    if (preApprovedIndex !== -1) {
      dbInstance.preApprovedEmails[preApprovedIndex].status = 'Registered';
    }

    dbInstance.users.push(newUser);
    saveDB(dbInstance);

    // Sync to Central spreadsheet
    logToGoogleWorkspace(
      trimmedEmail,
      name,
      'Teacher',
      classes.map((c) => `${c.grade}-${c.section}`).join(', '),
      'Teacher Self-Registration',
      '',
      '',
      'Successfully self-registered',
      'registered'
    ).catch((err) => console.error('Error on teacher register logging:', err));

    const { password: _, ...safeUser } = newUser;
    res.json({ success: true, user: safeUser });
  });

  // Approved Emails Admin Dashboard Managers
  app.get('/api/admin/pre-approved-emails', (req, res) => {
    const dbInstance = loadDB();
    res.json(dbInstance.preApprovedEmails || []);
  });

  app.post('/api/admin/pre-approved-email', (req, res) => {
    const { email, role } = req.body;
    if (!email || !role) {
      res.status(400).json({ error: 'Email and Role are required.' });
      return;
    }

    const trimmedEmail = email.trim().toLowerCase();
    if (!trimmedEmail.endsWith('@vavschool.in')) {
      res.status(400).json({ error: 'Domain Error: Only official @vavschool.in emails allowed.' });
      return;
    }

    const dbInstance = loadDB();
    if (!dbInstance.preApprovedEmails) {
      dbInstance.preApprovedEmails = [];
    }

    if (dbInstance.preApprovedEmails.some((p) => p.email.toLowerCase() === trimmedEmail)) {
      res.status(400).json({ error: 'This email is already in the approved list.' });
      return;
    }

    dbInstance.preApprovedEmails.push({ email: trimmedEmail, role, status: 'Pending' });
    saveDB(dbInstance);
    res.json({ success: true, preApprovedEmails: dbInstance.preApprovedEmails });
  });

  app.delete('/api/admin/pre-approved-email/:email', (req, res) => {
    const { email } = req.params;
    const dbInstance = loadDB();
    if (dbInstance.preApprovedEmails) {
      dbInstance.preApprovedEmails = dbInstance.preApprovedEmails.filter(
        (p) => p.email.toLowerCase() !== email.toLowerCase()
      );
      saveDB(dbInstance);
    }
    res.json({ success: true, preApprovedEmails: dbInstance.preApprovedEmails || [] });
  });

  // Auth: Check status (Super admin fallback or general mock token verify)
  app.get('/api/auth/user/:email', (req, res) => {
    const { email } = req.params;
    const dbInstance = loadDB();
    const user = dbInstance.users.find((u) => u.email.toLowerCase() === email.toLowerCase());
    if (user) {
      const { password: _, ...safeUser } = user;
       res.json({ user: safeUser });
    } else {
       res.status(404).json({ error: 'User not found' });
    }
  });

  // Students: Get student portfolio timeline
  app.get('/api/portfolio/timeline/:studentId', (req, res) => {
    const { studentId } = req.params;
    const dbInstance = loadDB();
    const records = dbInstance.portfolios.filter((p) => p.studentId === studentId);
     res.json(records);
  });

  // Student Portfolio: Get Download History
  app.get('/api/portfolio/download-history/:studentId', (req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    const { studentId } = req.params;
    const dbInstance = loadDB();
    const history = (dbInstance.downloadHistory || []).filter(
      (h) => (h.studentId || '').trim().toLowerCase() === (studentId || '').trim().toLowerCase()
    );
    // Sort chronological descending
    const sorted = [...history].sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
    console.log(`[Download History] Loaded ${sorted.length} entries for ${studentId}`);
    res.json(sorted);
  });

  // Student Portfolio: Add Download History Snapshot Record
  app.post('/api/portfolio/download-history', (req, res) => {
    const { studentId, grade, fileName, portfolioSnapshot } = req.body;
    console.log('[Download History] Attempting to log archive snapshot for student:', studentId, 'Grade:', grade);
    if (!studentId || !grade || !portfolioSnapshot) {
      console.error('[Download History] Validation failed: Missing required snapshot parameters', { studentId, grade, hasSnapshot: !!portfolioSnapshot });
      res.status(400).json({ error: 'Missing required snapshot parameters' });
      return;
    }

    const dbInstance = loadDB();
    if (!dbInstance.downloadHistory) {
      dbInstance.downloadHistory = [];
    }

    const newRecord = {
      id: 'dl-' + Date.now() + '-' + Math.round(Math.random() * 1000),
      studentId: String(studentId).trim().toLowerCase(),
      timestamp: new Date().toISOString(),
      grade: grade as '3' | '4' | '5',
      fileName: fileName || `Academic_Portfolio_Grade_${grade}.pdf`,
      portfolioSnapshot,
    };

    dbInstance.downloadHistory.push(newRecord);
    saveDB(dbInstance);
    console.log('[Download History] Successfully registered snapshot in DB with ID:', newRecord.id);

    res.json({ success: true, record: newRecord });
  });

  // Students: get portfolio
  app.get('/api/portfolio/:studentId/:grade', (req, res) => {
    const { studentId, grade } = req.params;
    const dbInstance = loadDB();
    
    // Find absolute record with student ID and correct Grade
    let record = dbInstance.portfolios.find(
      (p) => p.studentId === studentId && p.grade === grade
    );

    if (!record) {
      const student = dbInstance.users.find((u) => u.email === studentId);
      // Let's create a blank record for this student instantly
      record = {
        id: `${studentId.split('@')[0]}-g${grade}`,
        studentId,
        studentName: student ? student.name : studentId,
        grade: grade as '3' | '4' | '5',
        section: student?.section || 'A',
        academicYear: '2026-2027',
        bestWorkFiles: [],
        creativeFiles: [],
        achievementFiles: [],
        approvedByTeacher: false,
      };
      dbInstance.portfolios.push(record);
      saveDB(dbInstance);
    }

     res.json(record);
  });

  // Students: Update portfolio details
  app.post('/api/portfolio/update', (req, res) => {
    const { studentId, grade, fields } = req.body;
    if (!studentId || !grade) {
       res.status(400).json({ error: 'Missing student credentials' });
       return;
    }

    const dbInstance = loadDB();
    let index = dbInstance.portfolios.findIndex(
      (p) => p.studentId === studentId && p.grade === grade
    );

    const student = dbInstance.users.find((u) => u.email === studentId);
    if (index === -1) {
      const newRecord: AcademicRecord = {
        id: `${studentId.split('@')[0]}-g${grade}`,
        studentId,
        studentName: student ? student.name : studentId,
        grade: grade as '3' | '4' | '5',
        section: student?.section || 'A',
        academicYear: '2026-2027',
        bestWorkFiles: [],
        creativeFiles: [],
        achievementFiles: [],
        ...fields,
      };
      dbInstance.portfolios.push(newRecord);

      const changedKeys = Object.keys(fields || {});
      const detectedCategory = changedKeys.length > 0 
        ? mapToStudentPortalCategory(changedKeys[0])
        : 'About Me';

      dbInstance.logs.push({
        id: 'log-' + Date.now() + '-' + Math.round(Math.random() * 100),
        timestamp: new Date().toISOString(),
        studentId,
        studentName: student ? student.name : studentId,
        grade: grade as '3' | '4' | '5',
        section: student?.section || 'A',
        uploadType: detectedCategory,
        fileUrl: fields.studentPhoto || fields.familyPhoto || '',
        teacherComments: `Fields updated: ${changedKeys.slice(0, 3).join(', ')}${changedKeys.length > 3 ? '...' : ''}`,
        status: 'approved',
      });

      saveDB(dbInstance);

      logToGoogleWorkspace(
        studentId,
        student ? student.name : studentId,
        grade as string,
        student?.section || 'A',
        'Portfolio Created / Updated',
        'Fields updated: ' + Object.keys(fields).join(', '),
        '',
        'Initial setup',
        'success'
      ).catch((err) => console.error('Workspace background logging err:', err));

       res.json(newRecord);
       return;
     }

    // Merge non-immutable sheets indices
    dbInstance.portfolios[index] = {
      ...dbInstance.portfolios[index],
      ...fields,
    };

    const changedKeys = Object.keys(fields || {});
    const detectedCategory = changedKeys.length > 0 
      ? mapToStudentPortalCategory(changedKeys[0])
      : 'About Me';

    dbInstance.logs.push({
      id: 'log-' + Date.now() + '-' + Math.round(Math.random() * 100),
      timestamp: new Date().toISOString(),
      studentId,
      studentName: student ? student.name : studentId,
      grade: grade as '3' | '4' | '5',
      section: student?.section || 'A',
      uploadType: detectedCategory,
      fileUrl: fields.studentPhoto || fields.familyPhoto || '',
      teacherComments: `Fields updated: ${changedKeys.slice(0, 3).join(', ')}${changedKeys.length > 3 ? '...' : ''}`,
      status: 'approved',
    });

    saveDB(dbInstance);

    logToGoogleWorkspace(
      studentId,
      student ? student.name : studentId,
      grade as string,
      student?.section || 'A',
      'Portfolio Fields Updated',
      'Fields updated: ' + Object.keys(fields).join(', '),
      '',
      'Updated by student',
      'success'
    ).catch((err) => console.error('Workspace background logging err:', err));

     res.json(dbInstance.portfolios[index]);
  });

  // Upload portfolio attachments
  app.post('/api/portfolio/upload', upload.any(), (req, res) => {
    const files = req.files as Express.Multer.File[];
    const file = files && files[0];
    if (!file) {
       res.status(400).json({ error: 'No file provided' });
       return;
    }

    const { studentId, grade, uploadType } = req.body;
    if (!studentId || !grade || !uploadType) {
       res.status(400).json({ error: 'Missing required parameters' });
       return;
    }

    const dbInstance = loadDB();
    const portfolioIndex = dbInstance.portfolios.findIndex(
      (p) => p.studentId === studentId && p.grade === grade
    );

    const student = dbInstance.users.find((u) => u.email === studentId);
    const fileName = file.originalname;
    const fileUrl = `/uploads/${file.filename}`;
    const fileSize = `${(file.size / (1024 * 1024)).toFixed(2)} MB`;

    const newFileObj: UploadedFile = {
      id: 'file-' + Date.now() + '-' + Math.round(Math.random() * 100),
      fileName,
      fileUrl,
      fileSize,
      uploadType: uploadType as any,
      uploadedAt: new Date().toISOString(),
      grade: grade as '3' | '4' | '5',
      status: 'pending',
    };

    // Construct full file system destination logic folder simulation to console
    console.log(`[Google Drive Integration] Emulating upload folder for r.sonaa@vavschool.in:`);
    console.log(`Creating cloud node: r.sonaa@vavschool.in Drive/Grade ${grade}/${student?.name || studentId}/uploads/${fileName}`);

    // Create record in local simulated Google sheets database
    const newSheetLog: SheetLog = {
      id: 'log-' + Date.now(),
      timestamp: new Date().toISOString(),
      studentId,
      studentName: student ? student.name : studentId,
      grade: grade as '3' | '4' | '5',
      section: student?.section || 'A',
      uploadType: mapToStudentPortalCategory(uploadType),
      fileUrl: fileUrl,
      teacherComments: 'Awaiting Review',
      status: 'pending',
    };

    dbInstance.logs.push(newSheetLog);

    if (portfolioIndex === -1) {
      const newPortfolio: AcademicRecord = {
        id: `${studentId.split('@')[0]}-g${grade}`,
        studentId,
        studentName: student ? student.name : studentId,
        grade: grade as '3' | '4' | '5',
        section: student?.section || 'A',
        academicYear: '2026-2027',
        bestWorkFiles: uploadType === 'worksheet' || uploadType === 'project' || uploadType === 'certificate' ? [newFileObj] : [],
        creativeFiles: uploadType === 'creative' || uploadType === 'artwork' ? [newFileObj] : [],
        achievementFiles: uploadType === 'certificate' ? [newFileObj] : [],
        approvedByTeacher: false,
      };
      dbInstance.portfolios.push(newPortfolio);
    } else {
      const record = dbInstance.portfolios[portfolioIndex];
      if (uploadType === 'worksheet' || uploadType === 'project') {
        if (!record.bestWorkFiles) record.bestWorkFiles = [];
        record.bestWorkFiles.push(newFileObj);
      } else if (uploadType === 'creative' || uploadType === 'artwork') {
        if (!record.creativeFiles) record.creativeFiles = [];
        record.creativeFiles.push(newFileObj);
      } else if (uploadType === 'certificate') {
        if (!record.bestWorkFiles) record.bestWorkFiles = [];
        record.bestWorkFiles.push(newFileObj);
        if (!record.achievementFiles) record.achievementFiles = [];
        record.achievementFiles.push(newFileObj);
      } else if (uploadType === 'profile') {
        record.coverImage = fileUrl;
      } else if (uploadType === 'family') {
        record.familyImage = fileUrl;
      }
    }

    saveDB(dbInstance);

    // Asynchronously upload to Google Drive & log to Google Spreadsheet 24x7
    const streamUploadToDriveAndSyncSheet = async () => {
      const freshDb = loadDB();
      const settings = freshDb.googleDriveSettings;
      if (settings && settings.syncEnabled && settings.accessToken && settings.folderId) {
        console.log(`[Google Drive Integration] Processing immediate 24x7 cloud upload stream for ${fileName}...`);
        try {
          const fileBuffer = fs.readFileSync(file.path);
          const driveLink = await uploadFileToGoogleDrive(
            fileName,
            fileBuffer,
            file.mimetype,
            settings.folderId,
            settings.accessToken
          );

          if (driveLink) {
            console.log(`[Google Sync] File successfully synced to Drive: ${driveLink}`);
            const updateDb = loadDB();
            
            // Update the sheet log record
            const targetLog = updateDb.logs.find((l) => l.id === newSheetLog.id);
            if (targetLog) {
              targetLog.fileUrl = driveLink;
            }

            // Update the file URLs inside the portfolios object
            const portIdx = updateDb.portfolios.findIndex((p) => p.studentId === studentId && p.grade === grade);
            if (portIdx !== -1) {
              const rec = updateDb.portfolios[portIdx];
              const updateInFileList = (arr: any[]) => {
                if (!arr) return;
                const found = arr.find((f) => f.fileName === fileName);
                if (found) found.fileUrl = driveLink;
              };
              updateInFileList(rec.bestWorkFiles);
              updateInFileList(rec.creativeFiles);
              updateInFileList(rec.achievementFiles);
              if (uploadType === 'profile') rec.coverImage = driveLink;
              if (uploadType === 'family') rec.familyImage = driveLink;
            }
            saveDB(updateDb);

            // Row log sync
            await logToGoogleWorkspace(
              studentId,
              student ? student.name : studentId,
              grade as string,
              student?.section || 'A',
              `Attachment Uploaded: ${uploadType}`,
              fileName,
              driveLink,
              'Awaiting Review',
              'pending'
            );
            return;
          }
        } catch (uploadError) {
          console.error('[Google Drive Integration Error] streaming failed, falling back:', uploadError);
        }
      }

      // Default/Fallback row sync with raw express mock link
      await logToGoogleWorkspace(
        studentId,
        student ? student.name : studentId,
        grade as string,
        student?.section || 'A',
        `Attachment Uploaded: ${uploadType}`,
        fileName,
        `http://localhost:3000${fileUrl}`,
        'Awaiting Review',
        'pending'
      );
    };

    streamUploadToDriveAndSyncSheet().catch((err) => console.error('Immediate sync background task error:', err));

     res.json({ success: true, file: newFileObj });
  });

  // Associate Google Drive file link details with local record
  app.post('/api/portfolio/update-file-drive-info', (req, res) => {
    const { studentId, grade, fileId, googleDriveUrl, googleDriveId } = req.body;
    if (!studentId || !grade || !fileId) {
       res.status(400).json({ error: 'Missing credentials or file identifier' });
       return;
    }

    const dbInstance = loadDB();
    const portfolio = dbInstance.portfolios.find(
      (p) => p.studentId === studentId && p.grade === grade
    );

    if (!portfolio) {
       res.status(404).json({ error: 'Portfolio not found' });
       return;
    }

    const updateDriveInfo = (fileList: any[] | undefined) => {
      if (!fileList) return false;
      const f = fileList.find((item) => item.id === fileId);
      if (f) {
        f.googleDriveUrl = googleDriveUrl;
        f.googleDriveId = googleDriveId;
        f.fileUrl = googleDriveUrl || f.fileUrl;
        return true;
      }
      return false;
    };

    let updated = false;
    updated = updateDriveInfo(portfolio.bestWorkFiles) || updated;
    updated = updateDriveInfo(portfolio.creativeFiles) || updated;
    updated = updateDriveInfo(portfolio.achievementFiles) || updated;

    // Try to find the matching logs to update their url as well so they point directly to the cloud
    const sheetLog = dbInstance.logs.find(
      (l) => l.studentId === studentId && l.grade === grade && l.fileUrl && !l.fileUrl.startsWith('http')
    );
    if (sheetLog) {
      sheetLog.fileUrl = googleDriveUrl;
    }

    saveDB(dbInstance);
     res.json({ success: true, updated });
  });

  // Teacher feedback & comment updates
  app.post('/api/teacher/comment', (req, res) => {
    const { studentId, grade, fileId, uploadType, comment, action } = req.body;
    if (!studentId || !grade) {
       res.status(400).json({ error: 'Missing requirements' });
       return;
    }

    const dbInstance = loadDB();
    const student = dbInstance.users.find((u) => u.email === studentId);
    const portfolioIndex = dbInstance.portfolios.findIndex(
      (p) => p.studentId === studentId && p.grade === grade
    );

    if (portfolioIndex === -1) {
       res.status(404).json({ error: 'Portfolio not found' });
       return;
    }

    const portfolio = dbInstance.portfolios[portfolioIndex];

    // Check files
    const updateInFileList = (fileList: UploadedFile[] | undefined) => {
      if (!fileList) return false;
      const fIdx = fileList.findIndex((f) => f.id === fileId);
      if (fIdx !== -1) {
        fileList[fIdx].teacherFeedback = comment;
        if (action === 'approve') {
          fileList[fIdx].status = 'approved';
        } else if (action === 'return') {
          fileList[fIdx].status = 'returned';
        }
        return true;
      }
      return false;
    };

    let updated = false;
    updated = updateInFileList(portfolio.bestWorkFiles) || updated;
    updated = updateInFileList(portfolio.creativeFiles) || updated;
    updated = updateInFileList(portfolio.achievementFiles) || updated;

    const normalizedUploadType = mapToStudentPortalCategory(uploadType || 'review');

    // Also sync the spreadsheet simulation log
    const sheetLog = dbInstance.logs.find(
      (l) => l.studentId === studentId && l.grade === grade && l.uploadType === normalizedUploadType
    );
    if (sheetLog) {
      sheetLog.teacherComments = comment;
      if (action === 'approve') sheetLog.status = 'approved';
      if (action === 'return') sheetLog.status = 'returned';
    } else {
      // Append review sync row
      dbInstance.logs.push({
        id: 'log-' + Date.now(),
        timestamp: new Date().toISOString(),
        studentId,
        studentName: student ? student.name : studentId,
        grade: grade as '3' | '4' | '5',
        section: student?.section || 'A',
        uploadType: normalizedUploadType,
        fileUrl: '',
        teacherComments: comment,
        status: action === 'approve' ? 'approved' : 'pending',
      });
    }

    if (action === 'approve_portfolio') {
      portfolio.approvedByTeacher = true;
      portfolio.teacherFinalReview = comment;
      portfolio.reviewedDate = new Date().toISOString();
      updated = true;
    }

    saveDB(dbInstance);

    // Sync review details to Google Sheets central directory 24x7
    const freshLog = dbInstance.logs.find(
      (l) => l.studentId === studentId && l.grade === grade && l.uploadType === uploadType
    ) || dbInstance.logs[dbInstance.logs.length - 1];

    logToGoogleWorkspace(
      studentId,
      student ? student.name : studentId,
      grade as string,
      student?.section || 'A',
      `Feedback Submitted: ${action || 'comment'}`,
      freshLog?.fileUrl ? freshLog.fileUrl.split('/').pop() : 'portfolio',
      freshLog?.fileUrl || '',
      comment,
      action === 'approve' || action === 'approve_portfolio' ? 'approved' : 'returned'
    ).catch((err) => console.error('Workspace background comment log exception:', err));

     res.json({ success: true, portfolio });
  });

  // Admin users lists
  app.get('/api/admin/users', (req, res) => {
    const dbInstance = loadDB();
     res.json(dbInstance.users.map(({ password: _, ...safeUser }) => safeUser));
  });

  // Admin: Create Account
  app.post('/api/admin/user', (req, res) => {
    const { email, name, role, password, grade, section, rollNumber, classes } = req.body;
    if (!email || !name || !role || !password) {
       res.status(400).json({ error: 'Missing compulsory fields' });
       return;
    }

    const trimmedEmail = email.trim().toLowerCase();
    
    // Strict official domain checks
    if (!trimmedEmail.endsWith('@vavschool.in')) {
       res.status(400).json({ error: 'Identity Violation: Only @vavschool.in custom emails allowed.' });
       return;
    }

    const dbInstance = loadDB();
    if (dbInstance.users.some((u) => u.email.toLowerCase() === trimmedEmail)) {
       res.status(400).json({ error: 'Account already exists.' });
       return;
    }

    // Force student password format: VAV + [roll number's last 4 digits]
    const finalPassword = role === 'student' ? generateStudentPassword(rollNumber) : password;

    const newUser: User = {
      id: trimmedEmail,
      email: trimmedEmail,
      name,
      role,
      password: finalPassword,
      grade,
      section,
      rollNumber,
      classes,
      status: 'active',
      createdAt: new Date().toISOString(),
    };

    if (!dbInstance.preApprovedEmails) {
      dbInstance.preApprovedEmails = [];
    }
    const idx = dbInstance.preApprovedEmails.findIndex(p => p.email.toLowerCase() === trimmedEmail);
    if (idx !== -1) {
      dbInstance.preApprovedEmails[idx].role = role as any;
      dbInstance.preApprovedEmails[idx].status = 'Registered';
    } else {
      dbInstance.preApprovedEmails.push({ email: trimmedEmail, role: role as any, status: 'Registered' });
    }

    dbInstance.users.push(newUser);
    saveDB(dbInstance);
     res.json(newUser);
  });

  // Admin: Get Users with Credentials (including password) for secure exporting
  app.get('/api/admin/users/credentials', (req, res) => {
    const dbInstance = loadDB();
    res.json(dbInstance.users);
  });

  // Admin: Bulk Create Accounts
  app.post('/api/admin/users/bulk', (req, res) => {
    const { students } = req.body;
    if (!students || !Array.isArray(students)) {
      res.status(400).json({ error: 'Students array is required' });
      return;
    }

    const dbInstance = loadDB();
    if (!dbInstance.preApprovedEmails) {
      dbInstance.preApprovedEmails = [];
    }

    const skipped: string[] = [];
    const added: any[] = [];

    for (const student of students) {
      const { name, rollNumber, grade, section, email, password } = student;
      if (!email || !name || !grade || !section) {
        skipped.push(`${email || 'Unnamed'} (Missing required fields)`);
        continue; // skip malformed rows
      }

      const trimmedEmail = email.trim().toLowerCase();
      if (!trimmedEmail.endsWith('@vavschool.in')) {
        skipped.push(`${trimmedEmail} (Not @vavschool.in domain)`);
        continue;
      }

      // Check if user already exists
      const userExists = dbInstance.users.some((u) => u.email.toLowerCase() === trimmedEmail);
      if (userExists) {
        skipped.push(`${trimmedEmail} (Already Registered)`);
        continue;
      }

      // Generate password formatted as VAV + [roll number's last 4 digits]
      const finalPassword = generateStudentPassword(rollNumber);

      const newUser: User = {
        id: trimmedEmail,
        email: trimmedEmail,
        name: name.trim(),
        role: 'student',
        password: finalPassword,
        grade: String(grade).trim() as any,
        section: String(section).trim(),
        rollNumber: rollNumber ? String(rollNumber).trim() : undefined,
        status: 'active',
        createdAt: new Date().toISOString(),
      };

      // Ensure pre-approved list is synced
      const preIdx = dbInstance.preApprovedEmails.findIndex(p => p.email.toLowerCase() === trimmedEmail);
      if (preIdx !== -1) {
        dbInstance.preApprovedEmails[preIdx].role = 'student';
        dbInstance.preApprovedEmails[preIdx].status = 'Registered';
      } else {
        dbInstance.preApprovedEmails.push({ email: trimmedEmail, role: 'student', status: 'Registered' });
      }

      dbInstance.users.push(newUser);

      // Create initial blank portfolio documents for Grade 3, 4, 5
      for (const g of ['3', '4', '5'] as const) {
        const portId = `${trimmedEmail.split('@')[0]}-g${g}`;
        if (!dbInstance.portfolios.some((p) => p.id === portId)) {
          dbInstance.portfolios.push({
            id: portId,
            studentId: trimmedEmail,
            studentName: name.trim(),
            grade: g,
            section: String(section).trim(),
            academicYear: '2026-2027',
            bestWorkFiles: [],
            creativeFiles: [],
            achievementFiles: [],
            approvedByTeacher: false,
          });
        }
      }

      added.push({ email: trimmedEmail, name: name.trim(), password: finalPassword });
    }

    saveDB(dbInstance);

    res.json({
      success: true,
      addedCount: added.length,
      added,
      skippedCount: skipped.length,
      skipped,
    });
  });

  // Admin: Update User Status (Disable, Reset Password)
  app.post('/api/admin/user/update', (req, res) => {
    const { email, password, status, grade, section, rollNumber, classes, name, avatarUrl } = req.body;
    const dbInstance = loadDB();
    const userIndex = dbInstance.users.findIndex((u) => u.email === email);

    if (userIndex === -1) {
       res.status(404).json({ error: 'User account not found' });
       return;
    }

    if (password !== undefined) dbInstance.users[userIndex].password = password;
    if (status !== undefined) dbInstance.users[userIndex].status = status;
    if (grade !== undefined) dbInstance.users[userIndex].grade = grade;
    if (section !== undefined) dbInstance.users[userIndex].section = section;
    if (rollNumber !== undefined) dbInstance.users[userIndex].rollNumber = rollNumber;
    if (classes !== undefined) dbInstance.users[userIndex].classes = classes;
    if (name !== undefined) dbInstance.users[userIndex].name = name;
    if (avatarUrl !== undefined) dbInstance.users[userIndex].avatarUrl = avatarUrl;

    saveDB(dbInstance);
     res.json({ success: true, user: dbInstance.users[userIndex] });
  });

  // Admin: Delete User
  app.delete('/api/admin/user/:email', (req, res) => {
    const { email } = req.params;
    const dbInstance = loadDB();
    const targetEmail = decodeURIComponent(email).trim().toLowerCase();

    dbInstance.users = dbInstance.users.filter(
      (u) => (u.email || '').trim().toLowerCase() !== targetEmail
    );

    if (dbInstance.preApprovedEmails) {
      dbInstance.preApprovedEmails = dbInstance.preApprovedEmails.filter(
        (p) => (p.email || '').trim().toLowerCase() !== targetEmail
      );
    }

    saveDB(dbInstance);
    res.json({ success: true });
  });

  // Admin: Promote student to next grade
  app.post('/api/admin/promote', (req, res) => {
    const { studentId, nextGrade } = req.body;
    if (!studentId || !nextGrade) {
       res.status(400).json({ error: 'Missing promotion parameters' });
       return;
    }

    const dbInstance = loadDB();
    const user = dbInstance.users.find((u) => u.email === studentId);
    if (!user) {
       res.status(404).json({ error: 'Student not found.' });
       return;
    }

    const oldGrade = user.grade;
    user.grade = nextGrade as '3' | '4' | '5';
    saveDB(dbInstance);

     res.json({ success: true, oldGrade, newGrade: nextGrade });
  });

  // Admin: Update profile settings (name, password, avatarUrl)
  app.post('/api/admin/update-profile', (req, res) => {
    const { name, password, avatarUrl } = req.body;
    const dbInstance = loadDB();
    const admin = dbInstance.users.find((u) => u.id === 'r.sonaa@vavschool.in');
    if (admin) {
      if (name) admin.name = name;
      if (password) admin.password = password;
      if (avatarUrl !== undefined) admin.avatarUrl = avatarUrl;
      
      saveDB(dbInstance);
      res.json({ success: true, user: admin });
    } else {
      res.status(404).json({ error: 'Admin account r.sonaa@vavschool.in not found' });
    }
  });

  // Admin: Upload avatar photo
  app.post('/api/admin/upload-avatar', upload.any(), (req, res) => {
    const files = req.files as Express.Multer.File[];
    const file = files && files[0];
    if (!file) {
      res.status(400).json({ error: 'No avatar image file attached' });
      return;
    }
    const fileUrl = `/uploads/${file.filename}`;
    res.json({ success: true, url: fileUrl, avatarUrl: fileUrl });
  });

  // Admin: Google Drive/Sheets Setup configure
  app.post('/api/admin/sync-settings', (req, res) => {
    const { settings } = req.body;
    const dbInstance = loadDB();
    dbInstance.googleDriveSettings = {
      ...dbInstance.googleDriveSettings,
      ...settings,
    };
    saveDB(dbInstance);
     res.json({ success: true, settings: dbInstance.googleDriveSettings });
  });

  app.get('/api/admin/sync-settings', (req, res) => {
    const dbInstance = loadDB();
     res.json(dbInstance.googleDriveSettings);
  });

  // Google sheets table simulation data source
  app.get('/api/sheets/rows', (req, res) => {
    const dbInstance = loadDB();
     res.json(dbInstance.logs);
  });

  // Clear Spreadsheet Simulator Rows
  app.post('/api/sheets/clear', (req, res) => {
    const dbInstance = loadDB();
    dbInstance.logs = [];
    saveDB(dbInstance);
     res.json({ success: true, rows: [] });
  });

  // Full analytics dashboard metrics API
  app.get('/api/analytics/summary', (req, res) => {
    const dbInstance = loadDB();
    const activePortfolios = dbInstance.portfolios;
    const students = dbInstance.users.filter((u) => u.role === 'student');
    const teachers = dbInstance.users.filter((u) => u.role === 'teacher');

    // Recent activity timestamps
    const recentSubmissions = dbInstance.logs.slice(-10).reverse();

    // Stats calculations
    const statsGrade3 = activePortfolios.filter((p) => p.grade === '3');
    const statsGrade4 = activePortfolios.filter((p) => p.grade === '4');
    const statsGrade5 = activePortfolios.filter((p) => p.grade === '5');

    const totalStudents = students.length;
    const totalTeachers = teachers.length;
    const activeSessions = students.filter((s) => s.status === 'active').length + teachers.length + 1; // plus 1 admin
    const pendingReviews = dbInstance.logs.filter((l) => l.status === 'pending').length;

    // Calculate generic completion rates (mock analytics fields that correlate to completed pages)
    const getAvgCompletion = (items: AcademicRecord[]) => {
      if (items.length === 0) return 0;
      let totalScore = 0;
      items.forEach((item) => {
        let completionPoints = 0;
        if (item.coverQuote) completionPoints += 15;
        if (item.coverImage) completionPoints += 15;
        if (item.favoriteSubject) completionPoints += 15;
        if (item.familyDetails) completionPoints += 15;
        if (item.dreamCareer) completionPoints += 15;
        if (item.bestWorkFiles && item.bestWorkFiles.length > 0) completionPoints += 15;
        if (item.approvedByTeacher) completionPoints += 10;
        totalScore += Math.min(100, completionPoints);
      });
      return Math.round(totalScore / items.length);
    };

    const completionRate3 = getAvgCompletion(statsGrade3);
    const completionRate4 = getAvgCompletion(statsGrade4);
    const completionRate5 = getAvgCompletion(statsGrade5);

     res.json({
      summary: {
        totalStudents,
        totalTeachers,
        activeSessions,
        totalUploads: dbInstance.logs.length,
        pendingReviews,
        overallCompletion: Math.round((completionRate3 + completionRate4 + completionRate5) / 3),
      },
      gradeStats: [
        { grade: 'Grade 3', count: students.filter((s) => s.grade === '3').length, completion: completionRate3 },
        { grade: 'Grade 4', count: students.filter((s) => s.grade === '4').length, completion: completionRate4 },
        { grade: 'Grade 5', count: students.filter((s) => s.grade === '5').length, completion: completionRate5 },
      ],
      recentSubmissions,
    });
  });



  // Global Error Handler to catch Multer and other exceptions as JSON instead of HTML
  app.use((err: any, req: express.Request, res: express.Response, next: express.NextFunction) => {
    console.error('[Express Global Error]:', err);
    if (err instanceof multer.MulterError) {
      res.status(400).json({ error: `Upload error: ${err.message} (Field: ${err.field})` });
      return;
    }
    const status = err.status || err.statusCode || 500;
    res.status(status).json({ error: err.message || 'Internal Server Error' });
  });

  // Vite middleware setup
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[VAV CRM Server] Running on http://localhost:${PORT}`);
    console.log(`[VAV CRM Server] Pre-seeded accounts:`);
    console.log(` - Admin: r.sonaa@vavschool.in (vavadminpassword)`);
  });
}

startServer();
