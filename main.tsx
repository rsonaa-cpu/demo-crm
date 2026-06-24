/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Users,
  Search,
  Filter,
  CheckCircle,
  FileSpreadsheet,
  Palette,
  Award,
  ChevronRight,
  MessageSquare,
  Sparkles,
  Undo2,
  FileText,
  Star,
  LogOut,
  Settings,
  X,
  Menu,
  HelpCircle,
  BookOpen,
  LayoutDashboard,
  User as UserIcon,
  Users2,
  Heart,
  Compass,
  ClipboardList,
  MessageCircle,
  Clock,
  ArrowRight,
  Calendar
} from 'lucide-react';
import { User, AcademicRecord, UploadedFile } from '../types.ts';
import { WorkspaceSyncPanel } from './WorkspaceSyncPanel.tsx';
import { StudentGrowthChart } from './StudentGrowthChart.tsx';
import { getAccessToken, getOrCreateFolder, getOrCreateSpreadsheet, appendRowToSpreadsheet } from '../lib/workspace.ts';

interface TeacherDashboardProps {
  user: User;
  onLogout: () => void;
}

export function TeacherDashboard({ user, onLogout }: TeacherDashboardProps) {
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [students, setStudents] = useState<User[]>([]);
  const [selectedStudent, setSelectedStudent] = useState<User | null>(null);
  const [currentPortfolio, setCurrentPortfolio] = useState<AcademicRecord | null>(null);

  // Segment navigation state matches Admin dashboard format
  const [activeSegment, setActiveSegment] = useState<'students' | 'grades' | 'profile'>('students');

  // Educator Profile configuration states
  const [profileName, setProfileName] = useState(user.name);
  const [profileAvatarUrl, setProfileAvatarUrl] = useState(user.avatarUrl || '');
  const [profilePassword, setProfilePassword] = useState(user.password || '');
  const [profileUploadProgress, setProfileUploadProgress] = useState(false);
  
  // Filtering and search controls
  const [gradeFilter, setGradeFilter] = useState<'all' | '3' | '4' | '5'>('all');
  const [sectionFilter, setSectionFilter] = useState<string>('all');
  const [selectedClassVal, setSelectedClassVal] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState('');

  const handleClassSelectChange = (val: string) => {
    setSelectedClassVal(val);
    if (val === 'all' || val === '') {
      setGradeFilter('all');
      setSectionFilter('all');
      setSelectedStudent(null);
    } else {
      const [g, s] = val.split('-');
      setGradeFilter(g as any);
      setSectionFilter(s);
      setSelectedStudent(null);
    }
  };
  const [isLoading, setIsLoading] = useState(false);
  const [actionMsg, setActionMsg] = useState<string | null>(null);

  // Active review form
  const [selectedItemForReview, setSelectedItemForReview] = useState<{
    file: UploadedFile;
    type: 'worksheet' | 'creative' | 'certificate';
  } | null>(null);
  const [teacherCommentInput, setTeacherCommentInput] = useState('');
  
  // Custom states for simplified student portfolio view & feedback
  const [teacherSelectedTab, setTeacherSelectedTab] = useState<number>(1);
  const [newFeedbackText, setNewFeedbackText] = useState('');
  
  // Global year-end review signature stamp text
  const [yearEndReviewText, setYearEndReviewText] = useState('');

  // Fetch student roster
  const fetchStudents = async () => {
    setIsLoading(true);
    try {
      const res = await fetch('/api/admin/users');
      if (res.ok) {
        const list: User[] = await res.json();
        // Return only student role users
        const studentRoleUsers = list.filter((u) => u.role === 'student');
        setStudents(studentRoleUsers);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  };

  // Fetch teacher profile settings on mount
  const fetchTeacherProfile = async () => {
    try {
      const res = await fetch(`/api/auth/user/${user.email}`);
      if (res.ok) {
        const data = await res.json();
        if (data.user) {
          setProfileName(data.user.name || user.name);
          setProfileAvatarUrl(data.user.avatarUrl || user.avatarUrl || '');
          setProfilePassword(data.user.password || user.password || '');
        }
      }
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    fetchStudents();
    fetchTeacherProfile();
  }, []);

  const fetchStudentPortfolio = async (studentEmail: string, grade: '3' | '4' | '5') => {
    try {
      const res = await fetch(`/api/portfolio/${studentEmail}/${grade}`);
      if (res.ok) {
        const data: AcademicRecord = await res.json();
        setCurrentPortfolio(data);
        setYearEndReviewText(data.teacherFinalReview || '');
      }
    } catch (err) {
      console.error('Portfolio fetch failed: ', err);
    }
  };

  const handleSelectStudent = (student: User) => {
    setSelectedStudent(student);
    setSelectedItemForReview(null);
    setTeacherCommentInput('');
    setTeacherSelectedTab(1); // reset tab to summary page
    setNewFeedbackText(''); // reset typed feedback
    fetchStudentPortfolio(student.email, student.grade || '3');
    setIsSidebarOpen(false);
    setActiveSegment('students');
  };

  // Approve or Return individual upload file
  const handleSubmitFileReview = async (action: 'approve' | 'return') => {
    if (!selectedStudent || !currentPortfolio || !selectedItemForReview) return;
    const file = selectedItemForReview.file;
    const commentText = teacherCommentInput || (action === 'approve' ? 'Approved! Fine effort.' : 'Needs minor improvements.');
    
    try {
      const res = await fetch('/api/teacher/comment', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          studentId: selectedStudent.email,
          grade: currentPortfolio.grade,
          fileId: file.id,
          uploadType: file.uploadType,
          comment: commentText,
          action,
        }),
      });

      if (res.ok) {
        let actionMessage = `Successfully ${action}d file: "${file.fileName}". Cloud Synced.`;

        // Check for active Google Workspace session
        const workspaceToken = getAccessToken();
        if (workspaceToken) {
          try {
            setActionMsg(`Local review saved. Appending to central Google Sheets logger...`);
            const parentFolderId = await getOrCreateFolder('VAV School Student Portfolios');
            const spreadsheetId = await getOrCreateSpreadsheet(parentFolderId);
            
            await appendRowToSpreadsheet(spreadsheetId, [
              new Date().toISOString(),
              selectedStudent.email,
              selectedStudent.name,
              `Grade ${currentPortfolio.grade}`,
              currentPortfolio.section || 'A',
              `Teacher ${action.toUpperCase()}: ${file.uploadType}`,
              file.fileName,
              file.googleDriveUrl || 'Local attachment',
              commentText,
              action === 'approve' ? 'approved' : 'returned'
            ]);
            actionMessage = `Successfully ${action}d file: "${file.fileName}". Synced to central Google Sheets Audit trail! ✨📊`;
          } catch (gErr: any) {
            console.error('Google Sheets Review Sync failed:', gErr);
          }
        }

        setActionMsg(actionMessage);
        setSelectedItemForReview(null);
        setTeacherCommentInput('');
        fetchStudentPortfolio(selectedStudent.email, currentPortfolio.grade);
      }
    } catch (err) {
      console.error(err);
    }
  };

  // Sign off entire portfolio for selected student
  const handleApproveWholePortfolio = async () => {
    if (!selectedStudent || !currentPortfolio) return;
    const commentText = yearEndReviewText || 'Approved outstanding multi-year growth index portfolio.';
    
    try {
      const res = await fetch('/api/teacher/comment', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          studentId: selectedStudent.email,
          grade: currentPortfolio.grade,
          comment: commentText,
          action: 'approve_portfolio',
        }),
      });

      if (res.ok) {
        let actionMessage = 'Outstanding! Portfolio has been stamped with the APPROVED VAV SIGNATURE.';

        // Check for active Google Workspace session
        const workspaceToken = getAccessToken();
        if (workspaceToken) {
          try {
            setActionMsg(`Local sign-off saved. Syncing to Google Sheets...`);
            const parentFolderId = await getOrCreateFolder('VAV School Student Portfolios');
            const spreadsheetId = await getOrCreateSpreadsheet(parentFolderId);
            
            await appendRowToSpreadsheet(spreadsheetId, [
              new Date().toISOString(),
              selectedStudent.email,
              selectedStudent.name,
              `Grade ${currentPortfolio.grade}`,
              currentPortfolio.section || 'A',
              'TEACHER PORTFOLIO FINAL APPROVAL',
              'ALL FILES',
              'https://drive.google.com/drive/folders/',
              commentText,
              'APPROVED PORTFOLIO'
            ]);
            actionMessage = 'Outstanding! Portfolio approved, signed off, and synchronized to the Google Sheets spreadsheet tracker! 🏁🌩️';
          } catch (gErr: any) {
            console.error('Google Sheets signoff log failed:', gErr);
          }
        }

        setActionMsg(actionMessage);
        fetchStudentPortfolio(selectedStudent.email, currentPortfolio.grade);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleAddFeedbackMessage = async () => {
    if (!selectedStudent || !currentPortfolio || !newFeedbackText.trim()) return;
    setActionMsg(null);

    const newFb = {
      id: 'fb-' + Date.now(),
      date: new Date().toISOString(),
      teacherName: user.name,
      text: newFeedbackText.trim()
    };

    const updatedFeedbacks = [
      ...(currentPortfolio.teacherFeedbacks || []),
      newFb
    ];

    try {
      const res = await fetch('/api/portfolio/update', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          studentId: selectedStudent.email,
          grade: currentPortfolio.grade,
          fields: {
            teacherFeedbacks: updatedFeedbacks
          }
        }),
      });

      if (res.ok) {
        const updated = await res.json();
        setCurrentPortfolio(updated);
        setNewFeedbackText('');
        setActionMsg('Superb! Custom feedback message published to the student portal date-wise.');
        
        // Check for active Google Workspace session
        const workspaceToken = getAccessToken();
        if (workspaceToken) {
          try {
            const parentFolderId = await getOrCreateFolder('VAV School Student Portfolios');
            const spreadsheetId = await getOrCreateSpreadsheet(parentFolderId);
            await appendRowToSpreadsheet(spreadsheetId, [
              newFb.date,
              selectedStudent.email,
              selectedStudent.name,
              `Grade ${currentPortfolio.grade}`,
              currentPortfolio.section || 'A',
              'TEACHER FEEDBACK RECORD ADDED',
              'FEEDBACK COMMENT',
              '',
              newFb.text,
              'PUBLISHED'
            ]);
          } catch(gErr) {
            console.error('Google Workspace Sync review comment fail:', gErr);
          }
        }
      } else {
        setActionMsg('Failed to publish feedback message.');
      }
    } catch(err) {
      console.error(err);
      setActionMsg('Error connecting to feedback backend.');
    }
  };

  // Filters calculation helper
  const filteredStudents = students.filter((s) => {
    // If teacher has assigned classes and hasn't selected any class yet, don't show any students
    if (user.classes && user.classes.length > 0 && selectedClassVal === '') {
      return false;
    }

    // 1. Filter by designated teacher access roles classes (Preseeded mrs clark can view G3, G4. rahul views G5)
    const isTeacherAssigned = () => {
      if (user.classes && user.classes.length > 0) {
        return user.classes.some(
          (c) => c.grade === s.grade && (
            c.section?.toLowerCase() === 'all' ||
            c.section?.toLowerCase() === 'all sections' ||
            c.section?.toLowerCase() === s.section?.toLowerCase()
          )
        );
      }
      return true; // fallback
    };
    if (!isTeacherAssigned()) return false;

    // 2. Tab Filter
    if (gradeFilter !== 'all' && s.grade !== gradeFilter) return false;
    if (sectionFilter && sectionFilter.toLowerCase() !== 'all' && sectionFilter.toLowerCase() !== 'all sections' && s.section?.toLowerCase() !== sectionFilter?.toLowerCase()) return false;

    // 3. Search query
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      return (
        s.name.toLowerCase().includes(q) ||
        s.email.toLowerCase().includes(q) ||
        (s.rollNumber && s.rollNumber.toLowerCase().includes(q))
      );
    }
    return true;
  });

  return (
    <div className="h-screen w-screen flex flex-col bg-slate-50 overflow-hidden font-sans">
      {/* Mobile Top Navigation Header */}
      <div className="flex md:hidden items-center justify-between px-4 py-3 bg-white border-b border-slate-200 shrink-0 select-none z-30 shadow-xs">
        <div className="flex items-center gap-2.5">
          <button
            onClick={() => setIsSidebarOpen(true)}
            className="p-1.5 hover:bg-slate-100 rounded-lg text-slate-600 active:bg-slate-200 transition"
            aria-label="Open navigation menu"
          >
            <Menu className="h-5 w-5" />
          </button>
          <span className="text-xs font-black tracking-tight text-slate-800">VAV PORTFOLIO CRM</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-[10px] font-black uppercase tracking-wider bg-indigo-100 text-indigo-700 px-2 py-0.5 rounded-full">
            Teacher
          </span>
          <div className="h-2 w-2 bg-emerald-500 rounded-full animate-pulse" />
        </div>
      </div>

      {/* Workspace Area: Sidebar + Main Content side-by-side */}
      <div className="flex flex-1 min-h-0 overflow-hidden relative" id="teacher-workspace">
        {/* Mobile Backdrop overlay */}
        {isSidebarOpen && (
          <div
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs z-40 md:hidden transition-opacity"
            onClick={() => setIsSidebarOpen(false)}
          />
        )}

        {/* Teacher Navigation Header/Sidebar */}
        <aside
          className={`fixed inset-y-0 left-0 z-50 h-full w-64 bg-white border-r border-slate-200 flex flex-col shrink-0 overflow-hidden transform transition-transform duration-300 md:static md:translate-x-0 ${
            isSidebarOpen ? 'translate-x-0' : '-translate-x-full'
          }`}
          id="teacher-sidebar"
        >
          <div className="p-4 border-b border-slate-100 bg-gradient-to-tr from-sky-50 to-indigo-50 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <img
                src={profileAvatarUrl || "https://images.unsplash.com/photo-1544717305-2782549b5136?w=150"}
                referrerPolicy="no-referrer"
                className="w-9 h-9 object-cover rounded-xl shadow-sm border border-white"
                alt="Teacher avatar"
              />
              <div className="text-left">
                <h1 className="text-xs font-black text-slate-800 truncate max-w-[170px]">{profileName || user.name}</h1>
                <p className="text-[9px] text-indigo-600 font-bold uppercase tracking-wider truncate max-w-[170px]">{user.email}</p>
              </div>
            </div>
            {/* Mobile close button inside sidebar */}
            <button
              onClick={() => setIsSidebarOpen(false)}
              className="md:hidden p-1.5 hover:bg-slate-200/60 rounded-lg text-slate-500 transition cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <nav className="p-3 border-b border-slate-100 space-y-1 bg-white select-none">
            <button
              onClick={() => {
                setActiveSegment('students');
                setIsSidebarOpen(false);
              }}
              className={`w-full flex items-center gap-3 px-3 py-2.5 text-xs font-semibold rounded-xl transition cursor-pointer ${
                activeSegment === 'students' ? 'bg-indigo-50 text-indigo-700 font-bold shadow-xs' : 'text-slate-600 hover:bg-slate-50'
              }`}
            >
              <Users className="h-4 w-4 text-indigo-500" />
              <span>Students</span>
            </button>

            <button
              onClick={() => {
                setActiveSegment('grades');
                setIsSidebarOpen(false);
              }}
              className={`w-full flex items-center gap-3 px-3 py-2.5 text-xs font-semibold rounded-xl transition cursor-pointer ${
                activeSegment === 'grades' ? 'bg-emerald-50 text-emerald-700 font-bold shadow-xs' : 'text-slate-600 hover:bg-slate-50'
              }`}
            >
              <FileSpreadsheet className="h-4 w-4 text-emerald-500" />
              <span>Grades & Classes</span>
            </button>

            <button
              onClick={() => {
                setActiveSegment('profile');
                setIsSidebarOpen(false);
              }}
              className={`w-full flex items-center gap-3 px-3 py-2.5 text-xs font-semibold rounded-xl transition cursor-pointer ${
                activeSegment === 'profile' ? 'bg-indigo-50 text-indigo-700 font-bold shadow-xs' : 'text-slate-600 hover:bg-slate-50'
              }`}
            >
              <Settings className="h-4 w-4 text-rose-500" />
              <span>Educator Profile</span>
            </button>
          </nav>

          {activeSegment === 'students' || activeSegment === 'grades' ? (
            <>
              {/* Classes Info Block */}
              <div className="p-4 bg-indigo-50/50 border-b border-indigo-100/50 text-xs text-left">
                <p className="font-extrabold text-indigo-800 uppercase text-[10px] tracking-wider mb-2">My Assigned Classes</p>
                {user.classes && user.classes.length > 0 ? (
                  <select
                    value={selectedClassVal}
                    onChange={(e) => handleClassSelectChange(e.target.value)}
                    className="block w-full py-2 px-3 bg-white border border-slate-200 rounded-xl text-xs font-bold text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-400 cursor-pointer shadow-xs"
                  >
                    <option value="">Select Class...</option>
                    <option value="all">All Assigned Classes ({user.classes.length})</option>
                    {user.classes.map((cls, idx) => (
                      <option key={idx} value={`${cls.grade}-${cls.section}`}>
                        Grade {cls.grade} - {cls.section}
                      </option>
                    ))}
                  </select>
                ) : (
                  <span className="text-slate-500 font-medium font-sans">All Grades 3, 4, 5 & Sections</span>
                )}
              </div>

              {/* Student Navigator List */}
              <div className="flex-1 overflow-y-auto p-3 space-y-3 scrollbar-thin flex flex-col">
                {selectedClassVal === '' ? (
                  <div className="flex-1 flex flex-col items-center justify-center p-4 text-center text-slate-400 bg-slate-50/40 rounded-xl border border-dashed border-slate-200 select-none my-2">
                    <FileSpreadsheet className="h-7 w-7 text-indigo-300 stroke-1 mb-2 animate-pulse" />
                    <p className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">No Class Selected</p>
                    <p className="text-[9px] text-slate-400 mt-1 leading-normal max-w-[170px]">Select an assigned class above to work and see students.</p>
                  </div>
                ) : (
                  <>
                    <div className="space-y-1">
                      <div className="relative rounded-lg shadow-sm">
                        <input
                          type="text"
                          placeholder="Search roll or student..."
                          value={searchQuery || ''}
                          onChange={(e) => setSearchQuery(e.target.value)}
                          className="block w-full pl-8 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-indigo-300 focus:bg-white"
                        />
                        <div className="absolute inset-y-0 left-0 pl-2.5 flex items-center pointer-events-none text-slate-400">
                          <Search className="h-3.5 w-3.5" />
                        </div>
                      </div>
                    </div>

                    <hr className="border-slate-100" />

                    <div className="space-y-1 flex-1 overflow-y-auto">
                      <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest pl-2 font-black block mb-1">VAV Student Roster</label>
                      <div className="space-y-1 pt-1">
                        {filteredStudents.length === 0 ? (
                          <p className="text-center text-[10px] text-slate-400 py-4">No matching pupils</p>
                        ) : (
                          filteredStudents.map((s) => (
                            <button
                              key={s.email}
                              onClick={() => handleSelectStudent(s)}
                              className={`w-full flex items-center justify-between text-left px-3 py-2 rounded-xl transition ${
                                selectedStudent?.email === s.email ? 'bg-indigo-50 text-indigo-700 font-bold' : 'text-slate-600 hover:bg-slate-50'
                              }`}
                            >
                              <div className="overflow-hidden">
                                <p className="text-xs font-semibold truncate">{s.name}</p>
                                <p className="text-[9px] text-slate-400 font-mono">Roll: #{s.rollNumber} • Grade {s.grade}-{s.section}</p>
                              </div>
                              <ChevronRight className="h-3.5 w-3.5 text-slate-405 text-indigo-400" />
                            </button>
                          ))
                        )}
                      </div>
                    </div>
                  </>
                )}
              </div>
            </>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center p-6 text-center text-slate-400 select-none">
              <Settings className="h-10 w-10 stroke-1 text-slate-300 mb-2 animate-spin-slow" />
              <p className="text-xs font-bold uppercase tracking-wider text-slate-500">Settings Active</p>
              <p className="text-[9px] text-slate-400 mt-1 max-w-[180px]">Configure your dynamic educator profile, profile photo, and security password keys.</p>
            </div>
          )}



          <div className="p-3 border-t border-slate-100 flex flex-col gap-3 shrink-0 bg-white">
            <button
              onClick={onLogout}
              className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-red-600 bg-red-50 hover:bg-red-100 rounded-xl transition cursor-pointer font-sans"
            >
              <LogOut className="h-4 w-4" />
              <span>Sign Out</span>
            </button>
          </div>
        </aside>

        {/* Main Console Canvas */}
        <main className="flex-1 overflow-y-auto p-6 md:p-8 max-w-5xl">
        <header className="mb-6 pb-4 border-b border-slate-100 flex justify-between items-center bg-white p-4 rounded-2xl shadow-sm border">
          <div>
            <h2 className="text-lg font-bold text-slate-800">
              {activeSegment === 'profile'
                ? 'Educator Identity Manager 👤'
                : activeSegment === 'grades'
                ? 'Grades & Classroom Insights 📊'
                : 'Educator Evaluation Dashboard ✍️'}
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              {activeSegment === 'profile'
                ? 'Maintain your teacher account details and upload verification photos.'
                : activeSegment === 'grades'
                ? 'Insights regarding portfolio completion stats and final signature statuses.'
                : 'Review student portfolio progress logs and approve folders.'}
            </p>
          </div>
          <div className="flex items-center gap-2 text-xs bg-slate-50 px-3 py-1.5 rounded-xl border font-semibold text-slate-600">
            <BookOpen className="h-4 w-4 text-indigo-500" />
            <span>VAV International School Portal</span>
          </div>
        </header>

        {actionMsg && (
          <div className="mb-6 p-3.5 bg-emerald-50 border border-emerald-100 rounded-xl text-xs text-emerald-800 flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-emerald-600 shrink-0" />
            <span>{actionMsg}</span>
          </div>
        )}

        <AnimatePresence mode="wait">
          {activeSegment === 'profile' ? (
            <motion.div
              key="profile-settings"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="space-y-6"
            >
              {/* Profile Card Form */}
              <div className="bg-white p-6 rounded-3xl border border-slate-100 shadow-sm space-y-6 text-left">
                <div className="border-b pb-3 flex justify-between items-center">
                  <div>
                    <h3 className="text-sm font-bold uppercase tracking-widest text-slate-400">Educator Profile Details</h3>
                    <p className="text-xs text-slate-500">Edit your display name, adjust cloud profile picture or change school password keys.</p>
                  </div>
                  <span className="text-[10px] bg-indigo-100 text-indigo-800 font-extrabold px-2.5 py-1 rounded-full uppercase tracking-wider">
                    Teacher Account
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-6 text-xs text-slate-600">
                  {/* Photo preview & upload */}
                  <div className="md:col-span-1 border-r border-slate-100 pr-0 md:pr-6 flex flex-col items-center justify-start py-4 space-y-4 text-center">
                    <div className="relative">
                      <img
                        src={profileAvatarUrl || "https://images.unsplash.com/photo-1544717305-2782549b5136?w=150"}
                        referrerPolicy="no-referrer"
                        className="w-28 h-28 object-cover rounded-full border-4 border-slate-50 shadow-sm hover:opacity-90 transition"
                        alt="Teacher Avatar"
                      />
                      {profileUploadProgress && (
                        <div className="absolute inset-0 bg-slate-900/60 rounded-full flex items-center justify-center text-white font-bold text-[10px]">
                          Uploading...
                        </div>
                      )}
                    </div>

                    <div className="w-full space-y-2.5">
                      <div>
                        <label className="block text-[10px] uppercase font-bold text-slate-400 mb-1">Local Avatar File Upload</label>
                        <input
                          type="file"
                          accept="image/*"
                          onChange={async (e) => {
                            const file = e.target.files?.[0];
                            if (!file) return;
                            setProfileUploadProgress(true);
                            const formData = new FormData();
                            formData.append('file', file);
                            try {
                              const res = await fetch('/api/admin/upload-avatar', {
                                method: 'POST',
                                body: formData,
                              });
                              if (res.ok) {
                                const result = await res.json();
                                setProfileAvatarUrl(result.url || result.avatarUrl);
                                setActionMsg('Educator photo uploaded and stored successfully!');
                              } else {
                                const error = await res.json();
                                setActionMsg(`Avatar upload failed: ${error.error || 'Server error'}`);
                              }
                            } catch (err) {
                              console.error(err);
                              setActionMsg('Server error during upload avatar task.');
                            } finally {
                              setProfileUploadProgress(false);
                            }
                          }}
                          className="w-full text-[10px] text-slate-400 file:mr-2.5 file:py-1 file:px-2.5 file:rounded-xl file:border-0 file:text-[10px] file:font-semibold file:bg-indigo-50 file:text-indigo-700 hover:file:bg-indigo-100 transition cursor-pointer"
                        />
                      </div>

                      <div className="pt-2">
                        <label className="block text-[10px] uppercase font-bold text-slate-400 mb-1">Or direct web URL path</label>
                        <input
                          type="text"
                          value={profileAvatarUrl}
                          onChange={(e) => setProfileAvatarUrl(e.target.value)}
                          placeholder="https://example.com/avatar.png"
                          className="w-full rounded-xl border p-2 focus:ring-indigo-400 text-xs"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Form entries */}
                  <div className="md:col-span-2 space-y-4">
                    <div>
                      <label className="block text-slate-700 font-bold mb-1">Official School Email Address</label>
                      <input
                        disabled
                        type="text"
                        value={user.email}
                        className="w-full rounded-xl border p-2.5 bg-slate-50 text-slate-400 font-mono cursor-not-allowed font-bold"
                      />
                    </div>

                    <div>
                      <label className="block text-slate-700 font-bold mb-1">Display Name</label>
                      <input
                        required
                        type="text"
                        value={profileName}
                        onChange={(e) => setProfileName(e.target.value)}
                        placeholder="Educator Name"
                        className="w-full rounded-xl border p-2.5 bg-white text-slate-700 focus:ring-indigo-400 font-medium text-xs"
                      />
                    </div>

                    <div>
                      <label className="block text-slate-700 font-bold mb-1">Master Password Keyphrase</label>
                      <input
                        required
                        type="password"
                        value={profilePassword}
                        onChange={(e) => setProfilePassword(e.target.value)}
                        placeholder="••••••••"
                        className="w-full rounded-xl border p-2.5 bg-white text-slate-700 focus:ring-indigo-400 font-medium text-xs"
                      />
                    </div>

                    <div className="pt-2">
                      <button
                        type="button"
                        onClick={async () => {
                          setIsLoading(true);
                          try {
                            const res = await fetch('/api/admin/user/update', {
                              method: 'POST',
                              headers: { 'Content-Type': 'application/json' },
                              body: JSON.stringify({
                                email: user.email,
                                name: profileName,
                                password: profilePassword,
                                avatarUrl: profileAvatarUrl,
                              }),
                            });
                            if (res.ok) {
                              const data = await res.json();
                              if (data.success) {
                                setActionMsg('Educator identity credentials saved successfully!');
                              } else {
                                setActionMsg(`Failed to save: ${data.error || 'Server error'}`);
                              }
                            } else {
                              const error = await res.json();
                              setActionMsg(`Profile update failed: ${error.error || 'Request failure'}`);
                            }
                          } catch (err) {
                            console.error(err);
                            setActionMsg('Failed updating credentials pipeline connectivity.');
                          } finally {
                            setIsLoading(false);
                          }
                        }}
                        className="px-6 py-2.5 bg-indigo-600 hover:bg-indigo-700 font-extrabold text-white rounded-xl transition cursor-pointer flex items-center gap-1.5 shadow-md shadow-indigo-400/20"
                      >
                        <CheckCircle className="h-4 w-4" />
                        <span>Save Profile Credentials</span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {/* Google Interlinking Service panel */}
              <div className="bg-white p-6 rounded-3xl border border-slate-100 shadow-sm text-left">
                <div className="mb-4">
                  <h4 className="text-sm font-bold text-slate-800">🔗 Google Interlinking Service</h4>
                  <p className="text-xs text-slate-500 mt-1">
                    Connect your educator workspace with Google Drive to authorize seamless worksheet and roster synchronization.
                  </p>
                </div>
                <WorkspaceSyncPanel />
              </div>
            </motion.div>
          ) : activeSegment === 'grades' ? (
            <motion.div
              key="grades-overview"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="space-y-6"
            >
              <div className="bg-white p-6 rounded-3xl border border-slate-100 shadow-sm text-left font-sans">
                <div className="border-b pb-4 mb-6">
                  <h3 className="text-base font-bold text-slate-800">Class & Sections Progress Matrix</h3>
                  <p className="text-xs text-slate-500 mt-1">
                    Below is a dynamic index of the classes you instruct. Click "View Portfolio" on any pupil to review their files and publish teacher feedbacks.
                  </p>
                </div>

                {filteredStudents.length === 0 ? (
                  <div className="py-12 text-center text-slate-400">
                    <FileSpreadsheet className="h-12 w-12 stroke-1 text-slate-300 mx-auto mb-3" />
                    <p className="text-sm font-bold">No Students Match Selected Filters</p>
                    <p className="text-xs text-slate-500 mt-1">Adjust your Grade and Section filters in the sidebar static panel to see pupils.</p>
                  </div>
                ) : (
                  <div className="space-y-8">
                    {/* Groups by grade and section */}
                    {Array.from(new Set<string>(filteredStudents.map(s => `${s.grade || '3'}-${s.section || 'Sirius'}`))).map(groupKey => {
                      const [grpGrade, grpSection] = (groupKey as string).split('-');
                      const groupStudents = filteredStudents.filter(s => (s.grade || '3') === grpGrade && (s.section || 'Sirius') === grpSection);
                      
                      return (
                        <div key={groupKey} className="border border-slate-100 rounded-2xl p-4 bg-slate-50/40">
                          <div className="flex items-center justify-between border-b border-slate-100 pb-3 mb-4">
                            <div className="flex items-center gap-2">
                              <span className="text-xs font-black uppercase bg-indigo-100 text-indigo-700 px-3 py-1 rounded-lg">
                                Grade {grpGrade} - {grpSection}
                              </span>
                              <span className="text-xs text-slate-500 font-medium">({groupStudents.length} Students)</span>
                            </div>
                          </div>

                          <div className="overflow-x-auto">
                            <table className="w-full text-left text-xs">
                              <thead>
                                <tr className="border-b border-slate-100 text-slate-400 font-bold uppercase tracking-wider text-[10px]">
                                  <th className="py-2.5">Roll Number</th>
                                  <th className="py-2.5">Student Name</th>
                                  <th className="py-2.5">Email Address</th>
                                  <th className="py-2.5 text-center">Action</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-100 text-slate-600 font-medium">
                                {groupStudents.map(student => (
                                  <tr key={student.email} className="hover:bg-slate-50/50 transition">
                                    <td className="py-3 font-mono">#{student.rollNumber || 'N/A'}</td>
                                    <td className="py-3 text-slate-800 font-bold">{student.name}</td>
                                    <td className="py-3 text-slate-500 font-mono text-[11px]">{student.email}</td>
                                    <td className="py-2 text-center">
                                      <button
                                        onClick={() => handleSelectStudent(student)}
                                        className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold rounded-lg text-[10px] transition cursor-pointer"
                                      >
                                        View Portfolio
                                      </button>
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </motion.div>
          ) : !selectedStudent ? (
            <motion.div
              key="student-directory"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="space-y-6"
            >
              {selectedClassVal === '' ? (
                <div className="bg-white p-12 rounded-3xl border border-slate-100 shadow-sm text-center max-w-2xl mx-auto my-6 space-y-4">
                  <div className="w-16 h-16 bg-indigo-50 text-indigo-600 rounded-full flex items-center justify-center mx-auto shadow-xs">
                    <FileSpreadsheet className="h-8 w-8 stroke-1.5 animate-bounce-slow" />
                  </div>
                  <div>
                    <h3 className="text-lg font-bold text-slate-800">Welcome to Your Educator Console</h3>
                    <p className="text-xs text-slate-500 mt-2 max-w-md mx-auto leading-relaxed">
                      Select your assigned Class & Section from the dropdown menu in the sidebar to view the active students list, portfolio files, and submit grade feedback.
                    </p>
                  </div>
                  <div className="inline-flex gap-2 p-1.5 bg-slate-50 border border-slate-100 rounded-xl max-w-sm text-[10px] text-slate-400 font-mono">
                    <span>💡 Dynamic filters automatically stream authorized school pupil registrations.</span>
                  </div>
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div className="bg-gradient-to-tr from-indigo-50 to-white p-5 rounded-2xl border border-slate-100 shadow-xs text-left">
                      <span className="text-[10px] font-bold text-indigo-600 uppercase tracking-wider block">Class Roster Capacity</span>
                      <div className="flex items-baseline mt-2 gap-1">
                        <span className="text-3xl font-black text-slate-800">{filteredStudents.length}</span>
                        <span className="text-xs text-slate-400 font-semibold">pupils listed</span>
                      </div>
                      <p className="text-[10px] text-slate-400 leading-normal mt-2">Displaying students matching your current sidebar grade and section selection filters.</p>
                    </div>
                    <div className="bg-gradient-to-tr from-sky-50 to-white p-5 rounded-2xl border border-slate-100 shadow-xs text-left">
                      <span className="text-[10px] font-bold text-sky-600 uppercase tracking-wider block">Assigned Grade Filters</span>
                      <div className="flex items-baseline mt-2 gap-1">
                        <span className="text-2xl font-black text-slate-800 capitalize">{gradeFilter === 'all' ? 'All' : `Grade ${gradeFilter}`}</span>
                      </div>
                      <p className="text-[10px] text-slate-400 leading-normal mt-2">Filter is actively isolating student records to make verification easy.</p>
                    </div>
                    <div className="bg-gradient-to-tr from-emerald-50 to-white p-5 rounded-2xl border border-slate-100 shadow-xs text-left">
                      <span className="text-[10px] font-bold text-emerald-600 uppercase tracking-wider block">Assigned Section Filters</span>
                      <div className="flex items-baseline mt-2 gap-1">
                        <span className="text-2xl font-black text-slate-800 capitalize">{sectionFilter === 'all' ? 'All Sections' : sectionFilter}</span>
                      </div>
                      <p className="text-[10px] text-slate-400 leading-normal mt-2">Filter is actively narrowing down classrooms of VAV International.</p>
                    </div>
                  </div>

                  <div className="bg-white p-6 rounded-3xl border border-slate-100/70 shadow-sm text-left">
                    <div className="border-b pb-4 mb-6 flex justify-between items-center flex-wrap gap-2">
                      <div>
                        <h3 className="text-sm font-extrabold uppercase tracking-widest text-slate-400 mb-1 font-sans">Student Directory</h3>
                        <p className="text-xs text-slate-500">A high-fidelity lookup directory containing all active registered students in this group.</p>
                      </div>
                      <span className="text-[10px] font-extrabold bg-slate-100 text-slate-600 px-3 py-1 rounded-full uppercase tracking-wider font-mono">
                        {gradeFilter === 'all' ? 'All Grades' : `G${gradeFilter}`} • {sectionFilter === 'all' ? 'All Sections' : sectionFilter}
                      </span>
                    </div>

                    {filteredStudents.length === 0 ? (
                      <div className="p-12 text-center text-slate-400">
                        <Users className="h-12 w-12 stroke-1 text-slate-300 mx-auto mb-3" />
                        <p className="text-sm font-bold">No Students Registered Yet</p>
                        <p className="text-xs text-slate-500 mt-1">Pupils registering as students with your guided grade/section will automatically populate this dashboard directory.</p>
                      </div>
                    ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs font-sans">
                      <thead>
                        <tr className="border-b border-slate-100 text-slate-400 font-bold uppercase tracking-wider text-[10px]">
                          <th className="py-3">Pupil Name</th>
                          <th className="py-3">Grade & Section</th>
                          <th className="py-3">Roll ID</th>
                          <th className="py-3">Email Address</th>
                          <th className="py-3 text-center">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 text-slate-600 font-medium">
                        {filteredStudents.map((student) => (
                          <tr key={student.email} className="hover:bg-slate-50/50 transition">
                            <td className="py-3 flex items-center gap-3">
                              <div className="w-8 h-8 rounded-full bg-indigo-50 text-indigo-700 font-bold flex items-center justify-center text-xs">
                                {student.name.slice(0, 1).toUpperCase()}
                              </div>
                              <span className="font-bold text-slate-800 text-xs">{student.name}</span>
                            </td>
                            <td className="py-3">
                              <span className="bg-slate-100 text-slate-700 font-bold px-2 py-0.5 rounded-md text-[10px]">
                                Grade {student.grade || '3'} - {student.section || 'Sirius'}
                              </span>
                            </td>
                            <td className="py-3 font-mono text-[11px]">#{student.rollNumber || '301'}</td>
                            <td className="py-3 font-mono text-[11px] text-slate-400">{student.email}</td>
                            <td className="py-2 text-center">
                              <button
                                onClick={() => handleSelectStudent(student)}
                                className="px-3.5 py-1.5 bg-indigo-600 hover:bg-indigo-700 font-extrabold text-white rounded-xl text-[10px] transition cursor-pointer shadow-indigo-200 shadow-xs"
                              >
                                View Portfolio
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </>
          )}
        </motion.div>
          ) : (
            <motion.div
              key={selectedStudent.email}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className="space-y-6"
            >
              {/* Student Metadata Card Banner */}
              <div className="bg-white p-6 rounded-3xl border border-slate-100 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="text-left">
                  <h3 className="text-[10px] font-extrabold text-slate-400 uppercase tracking-widest mb-1 font-mono">EDUCATOR IN-LINE VIEWER</h3>
                  <h2 className="text-lg font-bold text-slate-800">{selectedStudent.name}</h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Email: {selectedStudent.email} | Roll: #{selectedStudent.rollNumber || '301'} | Course: Grade {currentPortfolio?.grade ?? selectedStudent.grade}-{currentPortfolio?.section ?? (selectedStudent.section || 'A')}
                  </p>
                </div>
                {currentPortfolio?.approvedByTeacher ? (
                  <span className="bg-emerald-50 text-emerald-700 border border-emerald-100/40 px-4 py-2 rounded-2xl text-xs font-bold flex items-center gap-1.5 uppercase tracking-wide">
                    <CheckCircle className="h-4 w-4 text-emerald-600" />
                    <span>Portfolio Approved</span>
                  </span>
                ) : (
                  <span className="bg-amber-50 text-amber-700 border border-amber-100/40 px-4 py-2 rounded-2xl text-xs font-bold uppercase tracking-wide shrink-0">
                    Pending Teacher Signature
                  </span>
                )}
              </div>

              {/* Exact 9 Tab Selector for Teacher View */}
              <div className="flex flex-wrap gap-1.5 border-b border-slate-200 pb-2">
                {[
                  { id: 1, label: 'Summary', icon: LayoutDashboard },
                  { id: 2, label: 'About Me', icon: UserIcon },
                  { id: 3, label: 'My Family', icon: Users2 },
                  { id: 4, label: 'Favorites', icon: Heart },
                  { id: 5, label: 'Goals', icon: Compass },
                  { id: 6, label: 'Achievements', icon: Award },
                  { id: 7, label: 'Reflections', icon: BookOpen },
                  { id: 8, label: 'Year Review', icon: ClipboardList },
                  { id: 9, label: 'Feedbacks', icon: MessageCircle }
                ].map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.id}
                      onClick={() => setTeacherSelectedTab(item.id)}
                      className={`flex items-center gap-1.5 px-3 py-2 text-xs font-bold rounded-xl transition cursor-pointer select-none ${
                        teacherSelectedTab === item.id
                          ? 'bg-indigo-500 text-white shadow-xs'
                          : 'bg-white text-slate-600 border border-slate-100 hover:bg-slate-50'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </div>

              {/* Tab Contents Renders */}
              <div className="bg-white p-6 rounded-3xl border border-slate-100/70 shadow-xs text-left">
                <AnimatePresence mode="wait">
                  
                  {/* T1: Summary Dashboard of student */}
                  {teacherSelectedTab === 1 && (
                    <motion.div
                      key="summary"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      className="space-y-6"
                    >
                      <h3 className="text-sm font-bold text-slate-800 border-b pb-2">Student Index Summary</h3>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        
                        {/* Progress card */}
                        <div className="bg-slate-50/50 p-4 rounded-2xl border border-slate-100 flex flex-col justify-between">
                          <div>
                            <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block">Completeness metric</span>
                            <span className="text-3xl font-extrabold text-slate-800 mt-2 block">
                              {(() => {
                                if (!currentPortfolio) return 0;
                                let scores = 0;
                                let total = 8;
                                if (currentPortfolio.studentPhoto || currentPortfolio.homeAddress) scores += 1;
                                if (currentPortfolio.familyPhoto) scores += 1;
                                if (currentPortfolio.favoriteSubject || currentPortfolio.favoriteTeacher) scores += 1;
                                if (currentPortfolio.dreamCareer || currentPortfolio.academicGoal) scores += 1;
                                if ((currentPortfolio.academicAchievementsList || []).length > 0 || (currentPortfolio.coscholasticAchievementsList || []).length > 0) scores += 1;
                                if (currentPortfolio.hardAtFirst || currentPortfolio.strategyUsed) scores += 1;
                                if (currentPortfolio.proudestAchievement || currentPortfolio.taughtSomeoneElse) scores += 1;
                                if (currentPortfolio.approvedByTeacher) scores += 1;
                                return Math.round((scores / total) * 100);
                              })()}%
                            </span>
                          </div>
                        </div>

                        {/* Quick metadata card */}
                        <div className="bg-slate-50/50 p-4 rounded-2xl border border-slate-100 flex items-center gap-4">
                          {currentPortfolio?.studentPhoto ? (
                            <img
                              src={currentPortfolio.studentPhoto}
                              alt="student"
                              className="w-14 h-14 rounded-full object-cover border border-slate-200"
                              referrerPolicy="no-referrer"
                            />
                          ) : (
                            <div className="w-14 h-14 bg-indigo-100 text-indigo-700 flex items-center justify-center font-bold text-xl rounded-full">
                              {selectedStudent.name.slice(0, 1)}
                            </div>
                          )}
                          <div>
                            <span className="text-[10px] text-slate-400 font-bold uppercase block">Quick Details</span>
                            <p className="text-xs font-bold text-slate-700">{selectedStudent.name}</p>
                            <p className="text-[10px] text-slate-500 mt-0.5 font-mono">Roll Number: #{selectedStudent.rollNumber || '301'}</p>
                          </div>
                        </div>
                      </div>

                      {/* Dynamic Learning Growth Chart */}
                      <div className="mt-6 border-t border-slate-100 pt-6">
                        <StudentGrowthChart 
                          studentId={selectedStudent.email} 
                          grade={currentPortfolio?.grade ?? selectedStudent.grade} 
                          portfolio={currentPortfolio} 
                        />
                      </div>
                    </motion.div>
                  )}

                  {/* T2: About Me */}
                  {teacherSelectedTab === 2 && (
                    <motion.div
                      key="about"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      className="space-y-4"
                    >
                      <h3 className="text-sm font-bold text-slate-800 border-b pb-2">About Me Details</h3>
                      
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                        
                        {/* Portrait Photo */}
                        <div className="flex flex-col items-center bg-slate-50/50 p-4 rounded-2xl text-center">
                          <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-3">Student Photo</span>
                          {currentPortfolio?.studentPhoto ? (
                            <img
                              src={currentPortfolio.studentPhoto}
                              alt="student portrait"
                              className="h-28 w-28 rounded-full object-cover border border-slate-200 shadow-xs"
                              referrerPolicy="no-referrer"
                            />
                          ) : (
                            <div className="h-28 w-28 bg-slate-100 rounded-full border border-dashed border-slate-300 flex items-center justify-center text-slate-400 text-xs">
                              No photo uploaded
                            </div>
                          )}
                        </div>

                        {/* Contacts & Address */}
                        <div className="md:col-span-2 space-y-3.5 text-xs">
                          <div>
                            <span className="text-slate-400 font-bold block">Home Address:</span>
                            <p className="text-slate-700 font-semibold bg-slate-50 p-2 rounded-xl border border-slate-100 mt-1">
                              {currentPortfolio?.homeAddress || 'Not registered yet'}
                            </p>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div>
                              <span className="text-slate-400 font-bold">Father's Name:</span>
                              <p className="font-bold text-slate-800 mt-0.5">{currentPortfolio?.fatherName || 'Not Set'}</p>
                            </div>
                            <div>
                              <span className="text-slate-400 font-bold">Father's Contact:</span>
                              <p className="font-mono text-slate-800 mt-0.5">{currentPortfolio?.fatherContact || 'Not Set'}</p>
                            </div>
                            <div>
                              <span className="text-slate-400 font-bold">Mother's Name:</span>
                              <p className="font-bold text-slate-800 mt-0.5">{currentPortfolio?.motherName || 'Not Set'}</p>
                            </div>
                            <div>
                              <span className="text-slate-400 font-bold">Mother's Contact:</span>
                              <p className="font-mono text-slate-800 mt-0.5">{currentPortfolio?.motherContact || 'Not Set'}</p>
                            </div>
                          </div>
                        </div>

                      </div>
                    </motion.div>
                  )}

                  {/* T3: My Family */}
                  {teacherSelectedTab === 3 && (
                    <motion.div
                      key="family"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      className="space-y-4"
                    >
                      <h3 className="text-sm font-bold text-slate-800 border-b pb-2">My Family Portrait</h3>
                      <div className="max-w-md mx-auto">
                        {currentPortfolio?.familyPhoto ? (
                          <div className="bg-slate-50 p-2 rounded-2xl border border-slate-100 shadow-sm text-center">
                            <img
                              src={currentPortfolio.familyPhoto}
                              alt="family photo description"
                              className="rounded-xl w-full max-h-[250px] object-cover"
                              referrerPolicy="no-referrer"
                            />
                            <p className="text-[11px] font-serif italic text-slate-500 mt-2">Family Portrait Attachment</p>
                          </div>
                        ) : (
                          <p className="text-xs text-slate-400 text-center py-8">No family photo has been filed by the student yet.</p>
                        )}
                      </div>
                    </motion.div>
                  )}

                  {/* T4: Favorites */}
                  {teacherSelectedTab === 4 && (
                    <motion.div
                      key="favorites"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      className="space-y-4"
                    >
                      <h3 className="text-sm font-bold text-slate-800 border-b pb-2">My Favorites & Metrics</h3>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-xs">
                        
                        <div className="space-y-2">
                          <div>
                            <span className="text-slate-400">Favorite Subject:</span>
                            <p className="font-bold text-slate-800">{currentPortfolio?.favoriteSubject || 'Not Set'}</p>
                          </div>
                          <div>
                            <span className="text-slate-400">Favorite Teacher:</span>
                            <p className="font-bold text-slate-800">{currentPortfolio?.favoriteTeacher || 'Not Set'}</p>
                          </div>
                          <div>
                            <span className="text-slate-400">Favorite Sport or Game:</span>
                            <p className="font-bold text-slate-800">{currentPortfolio?.favoriteSports || 'Not Set'}</p>
                          </div>
                          <div>
                            <span className="text-slate-400">Favorite Food:</span>
                            <p className="font-bold text-slate-800">{currentPortfolio?.favoriteFood || 'Not Set'}</p>
                          </div>
                        </div>

                        <div className="space-y-2">
                          <div>
                            <span className="text-slate-400 font-bold block">My Hobbies:</span>
                            <p className="text-slate-800 font-semibold bg-slate-50 p-1.5 rounded border mt-0.5">{currentPortfolio?.hobbiesText || 'Not Set'}</p>
                          </div>
                          
                          <div className="grid grid-cols-3 gap-2 mt-4">
                            <div className="bg-slate-50 p-2 rounded text-center">
                              <span className="text-[9px] text-slate-400 block font-mono">Age</span>
                              <span className="text-xs font-bold text-slate-700">{currentPortfolio?.studentAge || 'N/A'}</span>
                            </div>
                            <div className="bg-slate-50 p-2 rounded text-center">
                              <span className="text-[9px] text-slate-400 block font-mono">Height</span>
                              <span className="text-xs font-bold text-slate-700">{currentPortfolio?.studentHeight || 'N/A'}</span>
                            </div>
                            <div className="bg-slate-50 p-2 rounded text-center">
                              <span className="text-[9px] text-slate-400 block font-mono">Weight</span>
                              <span className="text-xs font-bold text-slate-700">{currentPortfolio?.studentWeight || 'N/A'}</span>
                            </div>
                          </div>
                        </div>

                      </div>
                    </motion.div>
                  )}

                  {/* T5: Goals & Ambitions */}
                  {teacherSelectedTab === 5 && (
                    <motion.div
                      key="goals"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      className="grid grid-cols-1 md:grid-cols-2 gap-6 text-xs divide-y md:divide-y-0 md:divide-x divide-slate-100"
                    >
                      <div className="space-y-3 md:pr-4">
                        <span className="text-xs font-bold text-indigo-700 tracking-wider">Dream & Objectives</span>
                        <div>
                          <span className="text-slate-400">My Dream to become:</span>
                          <p className="font-bold text-slate-800 italic mt-0.5">"{currentPortfolio?.dreamCareer || 'Not Set'}"</p>
                        </div>
                        <div>
                          <span className="text-slate-400">Academic Goal of the year:</span>
                          <p className="text-slate-700 font-semibold mt-1 bg-slate-50 p-2 rounded">{currentPortfolio?.academicGoal || 'Not Set'}</p>
                        </div>
                        <div>
                          <span className="text-slate-400">Personal Goal:</span>
                          <p className="text-slate-700 font-semibold mt-1 bg-slate-50 p-2 rounded">{currentPortfolio?.personalGoal || 'Not Set'}</p>
                        </div>
                      </div>

                      <div className="space-y-3 pt-3 md:pt-0 md:pl-6">
                        <span className="text-xs font-bold text-amber-700 tracking-wider">Behavior & Habits</span>
                        <div>
                          <span className="text-slate-400 font-bold block">🌱 Habits to develop to achieve goals:</span>
                          <ul className="list-disc pl-4 space-y-1 mt-1 text-slate-700">
                            {(currentPortfolio?.habitsToDevelop || []).map((h, i) => (
                              <li key={i}>{h}</li>
                            ))}
                            {(currentPortfolio?.habitsToDevelop || []).length === 0 && <li>No habits defined.</li>}
                          </ul>
                        </div>
                        <div>
                          <span className="text-slate-400 font-bold block">🛑 Habits to correct/alter to achievement:</span>
                          <ul className="list-disc pl-4 space-y-1 mt-1 text-slate-700">
                            {(currentPortfolio?.habitsToCorrect || []).map((h, i) => (
                              <li key={i}>{h}</li>
                            ))}
                            {(currentPortfolio?.habitsToCorrect || []).length === 0 && <li>No habits defined.</li>}
                          </ul>
                        </div>
                      </div>
                    </motion.div>
                  )}

                  {/* T6: Achievements */}
                  {teacherSelectedTab === 6 && (
                    <motion.div
                      key="achievements"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      className="grid grid-cols-1 md:grid-cols-2 gap-6 text-xs"
                    >
                      <div className="space-y-3">
                        <span className="text-xs font-semibold text-indigo-700 block border-b pb-1 font-mono uppercase tracking-wider">🎓 Academic Milestones</span>
                        {(currentPortfolio?.academicAchievementsList || []).length === 0 ? (
                          <p className="text-slate-400">No achievements registered yet.</p>
                        ) : (
                          <div className="space-y-2">
                            {(currentPortfolio?.academicAchievementsList || []).map(item => (
                              <div key={item.id} className="p-2.5 bg-slate-50 rounded-xl border border-slate-100">
                                <span className="text-[10px] text-slate-400 font-mono">{item.date}</span>
                                <p className="font-bold text-slate-700 mt-0.5">{item.title}</p>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>

                      <div className="space-y-3">
                        <span className="text-xs font-semibold text-amber-700 block border-b pb-1 font-mono uppercase tracking-wider">🎨 Co-Scholastic Awards</span>
                        {(currentPortfolio?.coscholasticAchievementsList || []).length === 0 ? (
                          <p className="text-slate-400">No achievements registered yet.</p>
                        ) : (
                          <div className="space-y-2">
                            {(currentPortfolio?.coscholasticAchievementsList || []).map(item => (
                              <div key={item.id} className="p-2.5 bg-slate-50 rounded-xl border border-slate-100">
                                <span className="text-[10px] text-slate-400 font-mono">{item.date}</span>
                                <p className="font-bold text-slate-700 mt-0.5">{item.title}</p>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </motion.div>
                  )}

                  {/* T7: Reflections */}
                  {teacherSelectedTab === 7 && (
                    <motion.div
                      key="reflections"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      className="space-y-3.5 text-xs"
                    >
                      <h3 className="text-sm font-bold text-slate-800 border-b pb-1">Reflective Analysis</h3>
                      <div>
                        <span className="text-slate-400 block font-bold">Something that was hard at first:</span>
                        <p className="font-semibold text-slate-700 bg-slate-50 p-2 rounded mt-1">{currentPortfolio?.hardAtFirst || 'No reflection entered by student'}</p>
                      </div>
                      <div>
                        <span className="text-slate-400 block font-bold">The strategy I used to get past it:</span>
                        <p className="font-semibold text-slate-700 bg-slate-50 p-2 rounded mt-1">{currentPortfolio?.strategyUsed || 'No reflection entered by student'}</p>
                      </div>
                      <div>
                        <span className="text-slate-400 block font-bold">How I feel about it now:</span>
                        <p className="font-semibold text-slate-700 bg-slate-50 p-2 rounded mt-1">{currentPortfolio?.feelAboutItNow || 'No reflection entered by student'}</p>
                      </div>
                    </motion.div>
                  )}

                  {/* T8: End of Term Review */}
                  {teacherSelectedTab === 8 && (
                    <motion.div
                      key="review"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      className="space-y-3.5 text-xs"
                    >
                      <h3 className="text-sm font-bold text-slate-800 border-b pb-1">End of Term Summary</h3>
                      <div>
                        <span className="text-slate-400 block font-bold">Proudest Achievement:</span>
                        <p className="font-semibold text-slate-700 bg-slate-50 p-2 rounded mt-1">{currentPortfolio?.proudestAchievement || 'No entry yet'}</p>
                      </div>
                      <div>
                        <span className="text-slate-400 block font-bold">One thing I taught someone else:</span>
                        <p className="font-semibold text-slate-700 bg-slate-50 p-2 rounded mt-1">{currentPortfolio?.taughtSomeoneElse || 'No entry yet'}</p>
                      </div>
                      <div>
                        <span className="text-slate-400 block font-bold">Biggest surprise this term:</span>
                        <p className="font-semibold text-slate-700 bg-slate-50 p-2 rounded mt-1">{currentPortfolio?.biggestSurprise || 'No entry yet'}</p>
                      </div>
                    </motion.div>
                  )}

                  {/* T9: Feedbacks Timeline and messaging entry (LATEST on top) */}
                  {teacherSelectedTab === 9 && (
                    <motion.div
                      key="feedbacks"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      className="space-y-4 text-xs"
                    >
                      <h3 className="text-sm font-bold text-slate-800 border-b pb-2">Teacher Feedback & Messaging Center</h3>
                      
                      {/* Teacher message publisher row */}
                      <div className="bg-slate-50 p-4 border border-slate-100 rounded-xl space-y-2">
                        <span className="font-bold text-slate-700">Write Message update to {selectedStudent.name}'s page:</span>
                        <textarea
                          value={newFeedbackText}
                          onChange={(e) => setNewFeedbackText(e.target.value)}
                          placeholder="Type an evaluation message, e.g. Brilliant story reflections, Aarav! Try structuring your goals nicely..."
                          rows={2}
                          className="w-full border rounded-xl p-2 bg-white text-xs text-slate-700 focus:outline-indigo-500"
                        />
                        <button
                          onClick={handleAddFeedbackMessage}
                          disabled={!newFeedbackText.trim()}
                          className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 font-extrabold text-white text-[10px] rounded-lg transition disabled:bg-slate-300 disabled:cursor-not-allowed cursor-pointer"
                        >
                          Send Message / Save Update
                        </button>
                      </div>

                      <div className="space-y-2 mt-4">
                        <span className="font-bold text-slate-400 block font-mono uppercase tracking-widest">Chronological Feedback Logs</span>
                        
                        {(!currentPortfolio?.teacherFeedbacks || currentPortfolio.teacherFeedbacks.length === 0) ? (
                          <p className="text-slate-400 text-center py-6">No previous messages have been logged yet.</p>
                        ) : (
                          <div className="space-y-3.5 max-h-[250px] overflow-y-auto pr-1">
                            {[...currentPortfolio.teacherFeedbacks]
                              .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
                              .map((fb) => (
                                <div key={fb.id} className="p-3 bg-slate-50 border border-slate-100/70 rounded-xl relative overflow-hidden pl-4">
                                  <div className="absolute top-0 left-0 bg-indigo-500 w-1 h-full" />
                                  <div className="flex justify-between items-center mb-1 bg-white/30 p-0.5">
                                    <span className="font-extrabold text-slate-800">{fb.teacherName} (You)</span>
                                    <span className="text-[9px] text-slate-400 font-mono font-bold">
                                      {new Date(fb.date).toLocaleString()}
                                    </span>
                                  </div>
                                  <p className="text-slate-600 leading-relaxed font-serif whitespace-pre-wrap">
                                    "{fb.text}"
                                  </p>
                                </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </motion.div>
                  )}

                </AnimatePresence>
              </div>

              {/* YEAR END CRITICAL REVIEW SIGNATURE */}
              <div className="bg-white p-6 rounded-3xl border border-slate-100 shadow-xs space-y-4 text-left">
                <h3 className="text-sm font-bold text-slate-800 font-display text-indigo-900 border-b pb-2">Academic Sign-off Signature Stamps</h3>
                <p className="text-xs text-slate-500 leading-relaxed">
                  Upon comprehensive review of worksheets and creations, input descriptive feedback and legally lock/approve the Grade portfolio progress cards. 
                </p>
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">Final Sign-off Comments</label>
                  <textarea
                    value={yearEndReviewText || ''}
                    onChange={(e) => setYearEndReviewText(e.target.value)}
                    placeholder="Mrs. Clara's Final Review: Aarav has shown outstanding logical proficiency in Mathematics and spatial modeling..."
                    rows={3}
                    className="w-full rounded-xl border border-slate-200 p-2.5 text-xs text-slate-700 focus:ring-indigo-450"
                  />
                </div>
                <button
                  onClick={handleApproveWholePortfolio}
                  className="bg-indigo-600 bg-gradient-to-tr from-indigo-500 to-indigo-600 hover:from-indigo-600 hover:to-indigo-700 text-white font-bold text-xs py-2 px-4 rounded-xl shadow-xs cursor-pointer select-none"
                >
                  Apply Verified VAV Approval Stamp
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      {/* Review Dialog Modal Overlay Backdrop */}
      {selectedItemForReview && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <motion.div
            initial={{ scale: 0.9, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-100 text-left relative"
          >
            <div className="flex justify-between items-center mb-4">
              <h4 className="text-sm font-bold text-slate-800 truncate">Feedback: {selectedItemForReview.file.fileName}</h4>
              <button
                onClick={() => setSelectedItemForReview(null)}
                className="text-slate-400 hover:text-slate-600"
                aria-label="Close review dialog"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">Feedback Comments / Star Grade Stamp Remarks</label>
                <textarea
                  value={teacherCommentInput || ''}
                  onChange={(e) => setTeacherCommentInput(e.target.value)}
                  placeholder="e.g. Magnificent geometry worksheets, Aarav! Try keeping drawing borders precise."
                  rows={4}
                  className="w-full rounded-xl border border-slate-200 p-2.5 text-xs"
                />
              </div>

              <div className="grid grid-cols-2 gap-2 mt-4 pt-4 border-t">
                <button
                  onClick={() => handleSubmitFileReview('return')}
                  className="py-2 bg-amber-50 hover:bg-amber-100 text-amber-700 font-bold rounded-xl text-xs flex justify-center items-center gap-1.5"
                >
                  <Undo2 className="h-4 w-4" />
                  <span>Request Revision</span>
                </button>

                <button
                  onClick={() => handleSubmitFileReview('approve')}
                  className="py-2 bg-emerald-500 hover:bg-emerald-600 text-white font-bold rounded-xl text-xs flex justify-center items-center gap-1.5"
                >
                  <CheckCircle className="h-4 w-4" />
                  <span>Approve & Lock</span>
                </button>
              </div>
            </div>
          </motion.div>
        </div>
      )}
      </div>

    </div>
  );
}
