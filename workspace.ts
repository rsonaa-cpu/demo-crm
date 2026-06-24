/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  LayoutDashboard,
  User,
  Users2,
  Heart,
  Compass,
  Award,
  BookOpen,
  ClipboardList,
  MessageCircle,
  Plus,
  Trash2,
  UploadCloud,
  CheckCircle,
  Clock,
  ArrowRight,
  Menu,
  X,
  Sparkles,
  Home,
  LogOut,
  Calendar,
  DownloadCloud
} from 'lucide-react';
import { User as UserType, AcademicRecord, DownloadHistoryRecord } from '../types.ts';
import { WorkspaceSyncPanel } from './WorkspaceSyncPanel.tsx';
import { DownloadSection } from './DownloadSection.tsx';
import { getAccessToken, getOrCreateFolder, uploadFileToFolder, getOrCreateSpreadsheet, appendRowToSpreadsheet } from '../lib/workspace.ts';

interface StudentDashboardProps {
  user: UserType;
  onLogout: () => void;
}

export function StudentDashboard({ user, onLogout }: StudentDashboardProps) {
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<number>(1);
  const [selectedGrade, setSelectedGrade] = useState<'3' | '4' | '5'>(user.grade || '3');
  const [portfolio, setPortfolio] = useState<AcademicRecord | null>(null);
  const [timeline, setTimeline] = useState<AcademicRecord[]>([]);
  const [downloadHistoryList, setDownloadHistoryList] = useState<DownloadHistoryRecord[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  
  // Loading states
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // --- 1. Pages form states ---
  // Page 2: About Me
  const [studentPhoto, setStudentPhoto] = useState('');
  const [homeAddress, setHomeAddress] = useState('');
  const [fatherName, setFatherName] = useState('');
  const [fatherContact, setFatherContact] = useState('');
  const [motherName, setMotherName] = useState('');
  const [motherContact, setMotherContact] = useState('');

  // Page 3: My Family
  const [familyPhoto, setFamilyPhoto] = useState('');

  // Page 4: My Favorites
  const [favoriteSubject, setFavoriteSubject] = useState('');
  const [favoriteTeacher, setFavoriteTeacher] = useState('');
  const [favoriteSports, setFavoriteSports] = useState('');
  const [favoriteFood, setFavoriteFood] = useState('');
  const [hobbiesText, setHobbiesText] = useState('');
  const [studentAge, setStudentAge] = useState('');
  const [studentHeight, setStudentHeight] = useState('');
  const [studentWeight, setStudentWeight] = useState('');

  // Page 5: Goals & Habits
  const [dreamCareer, setDreamCareer] = useState('');
  const [academicGoal, setAcademicGoal] = useState('');
  const [personalGoal, setPersonalGoal] = useState('');
  // Habit placeholders
  const [habitDev1, setHabitDev1] = useState('');
  const [habitDev2, setHabitDev2] = useState('');
  const [habitCorr1, setHabitCorr1] = useState('');
  const [habitCorr2, setHabitCorr2] = useState('');

  // Page 6: Achievements ADD form State
  const [achDate, setAchDate] = useState('');
  const [achTitle, setAchTitle] = useState('');
  const [achCategory, setAchCategory] = useState<'academic' | 'coscholastic'>('academic');

  // Page 7: Reflections
  const [hardAtFirst, setHardAtFirst] = useState('');
  const [strategyUsed, setStrategyUsed] = useState('');
  const [feelAboutItNow, setFeelAboutItNow] = useState('');

  // Page 8: End of Term Review
  const [proudestAchievement, setProudestAchievement] = useState('');
  const [taughtSomeoneElse, setTaughtSomeoneElse] = useState('');
  const [biggestSurprise, setBiggestSurprise] = useState('');

  const isEditable = selectedGrade === user.grade;

  // Exact 10 sidebar items
  const sidebarItems = [
    { id: 1, label: 'Dashboard', icon: LayoutDashboard, color: 'text-indigo-500' },
    { id: 2, label: 'About Me', icon: User, color: 'text-rose-500' },
    { id: 3, label: 'My Family', icon: Users2, color: 'text-emerald-500' },
    { id: 4, label: 'My Favorites', icon: Heart, color: 'text-pink-500' },
    { id: 5, label: 'Goals & Habits', icon: Compass, color: 'text-amber-500' },
    { id: 6, label: 'My Achievements', icon: Award, color: 'text-yellow-500' },
    { id: 7, label: 'My Reflections', icon: BookOpen, color: 'text-teal-500' },
    { id: 8, label: 'End of Term Review', icon: ClipboardList, color: 'text-purple-500' },
    { id: 9, label: "Teacher's Feedback", icon: MessageCircle, color: 'text-sky-500' },
    { id: 10, label: 'Download Section', icon: DownloadCloud, color: 'text-indigo-600' },
  ];

  const fetchPortfolio = async () => {
    setIsLoading(true);
    try {
      const res = await fetch(`/api/portfolio/${user.email}/${selectedGrade}`);
      if (res.ok) {
        const data: AcademicRecord = await res.json();
        setPortfolio(data);

        // Load into state values safely
        setStudentPhoto(data.studentPhoto || '');
        setHomeAddress(data.homeAddress || '');
        setFatherName(data.fatherName || '');
        setFatherContact(data.fatherContact || '');
        setMotherName(data.motherName || '');
        setMotherContact(data.motherContact || '');

        setFamilyPhoto(data.familyPhoto || '');

        setFavoriteSubject(data.favoriteSubject || '');
        setFavoriteTeacher(data.favoriteTeacher || '');
        setFavoriteSports(data.favoriteSports || '');
        setFavoriteFood(data.favoriteFood || '');
        setHobbiesText(data.hobbiesText || '');
        setStudentAge(data.studentAge || '');
        setStudentHeight(data.studentHeight || '');
        setStudentWeight(data.studentWeight || '');

        setDreamCareer(data.dreamCareer || '');
        setAcademicGoal(data.academicGoal || '');
        setPersonalGoal(data.personalGoal || '');

        const devArr = data.habitsToDevelop || [];
        setHabitDev1(devArr[0] || '');
        setHabitDev2(devArr[1] || '');

        const corrArr = data.habitsToCorrect || [];
        setHabitCorr1(corrArr[0] || '');
        setHabitCorr2(corrArr[1] || '');

        setHardAtFirst(data.hardAtFirst || '');
        setStrategyUsed(data.strategyUsed || '');
        setFeelAboutItNow(data.feelAboutItNow || '');

        setProudestAchievement(data.proudestAchievement || '');
        setTaughtSomeoneElse(data.taughtSomeoneElse || '');
        setBiggestSurprise(data.biggestSurprise || '');
      }
    } catch (err) {
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  };

  const fetchTimeline = async () => {
    try {
      const res = await fetch(`/api/portfolio/timeline/${user.email}`);
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data)) {
          setTimeline(data);
        }
      }
    } catch (err) {
      console.error('Error timeline:', err);
    }
  };

  const fetchDownloadHistory = async (showSpinner = false) => {
    try {
      if (showSpinner) {
        setHistoryLoading(true);
      }
      const res = await fetch(`/api/portfolio/download-history/${encodeURIComponent(user.email)}?_t=${Date.now()}`);
      if (res.ok) {
        const data = await res.json();
        setDownloadHistoryList(Array.isArray(data) ? data : []);
      }
    } catch (err) {
      console.error('Error load download history:', err);
    } finally {
      if (showSpinner) {
        setHistoryLoading(false);
      }
    }
  };

  useEffect(() => {
    fetchPortfolio();
    fetchTimeline();
    fetchDownloadHistory(true);
    setMessage(null);
  }, [selectedGrade]);

  const handleSaveFields = async () => {
    if (!isEditable) return;
    setIsSaving(true);
    setMessage(null);

    const mergedFields = {
      studentPhoto,
      homeAddress,
      fatherName,
      fatherContact,
      motherName,
      motherContact,
      familyPhoto,
      favoriteSubject,
      favoriteTeacher,
      favoriteSports,
      favoriteFood,
      hobbiesText,
      studentAge,
      studentHeight,
      studentWeight,
      dreamCareer,
      academicGoal,
      personalGoal,
      habitsToDevelop: [habitDev1.trim(), habitDev2.trim()].filter(Boolean),
      habitsToCorrect: [habitCorr1.trim(), habitCorr2.trim()].filter(Boolean),
      hardAtFirst,
      strategyUsed,
      feelAboutItNow,
      proudestAchievement,
      taughtSomeoneElse,
      biggestSurprise,
    };

    try {
      const res = await fetch('/api/portfolio/update', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          studentId: user.email,
          grade: selectedGrade,
          fields: mergedFields,
        }),
      });

      if (res.ok) {
        const updated = await res.json();
        setPortfolio(updated);
        setMessage({ type: 'success', text: 'Portfolio fields updated successfully!' });
        fetchTimeline();
      } else {
        setMessage({ type: 'error', text: 'Failed to save portfolio fields. Please try again.' });
      }
    } catch (err) {
      setMessage({ type: 'error', text: 'Error connecting to server. Please try again.' });
    } finally {
      setIsSaving(false);
    }
  };

  // Image Upload handler for Profile photo or Family photo
  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>, fieldName: 'studentPhoto' | 'familyPhoto') => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    setIsLoading(true);
    setMessage(null);
    const file = files[0];
    const formData = new FormData();
    formData.append('file', file);
    formData.append('studentId', user.email);
    formData.append('grade', selectedGrade);
    formData.append('uploadType', fieldName === 'studentPhoto' ? 'profile' : 'family');

    try {
      const response = await fetch('/api/portfolio/upload', {
        method: 'POST',
        body: formData,
      });

      if (response.ok) {
        const resData = await response.json();
        const fileUrl = resData.file?.fileUrl || '';
        
        // Temporarily put in state but let's save immediately
        let updatedPhotoRef = fileUrl;
        if (fieldName === 'studentPhoto') {
          setStudentPhoto(fileUrl);
        } else {
          setFamilyPhoto(fileUrl);
        }

        // Auto sync with workspace if logged in
        const workspaceToken = getAccessToken();
        let finalSuccessMsg = 'Photo updated successfully!';

        if (workspaceToken && resData.file) {
          try {
            setMessage({ type: 'success', text: 'Uploading photo to Google Drive backup path... ☁️' });
            const parentFolderId = await getOrCreateFolder('VAV School Student Portfolios');
            const gradeFolderPath = `Grade ${selectedGrade} Portfolios`;
            const gradeFolderId = await getOrCreateFolder(gradeFolderPath, parentFolderId);
            const studentFolderPath = `${user.name} - ${user.email}`;
            const studentFolderId = await getOrCreateFolder(studentFolderPath, gradeFolderId);
            const gFile = await uploadFileToFolder(file, `${fieldName}_${file.name}`, studentFolderId);
            
            // Log in sheet
            const spreadsheetId = await getOrCreateSpreadsheet(parentFolderId);
            await appendRowToSpreadsheet(spreadsheetId, [
              new Date().toISOString(),
              user.email,
              user.name,
              String(selectedGrade),
              user.section || 'A',
              fieldName,
              file.name,
              gFile.webViewLink,
              'Auto Backed up Photo',
              'approved'
            ]);

            updatedPhotoRef = gFile.webViewLink;
            if (fieldName === 'studentPhoto') {
              setStudentPhoto(gFile.webViewLink);
            } else {
              setFamilyPhoto(gFile.webViewLink);
            }

            finalSuccessMsg = 'Photo uploaded and synced with Google Drive & logged into Google Sheets!';
          } catch (gErr) {
            console.error('Photo workspace sync issue:', gErr);
          }
        }

        // Save field
        await fetch('/api/portfolio/update', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            studentId: user.email,
            grade: selectedGrade,
            fields: { [fieldName]: updatedPhotoRef }
          }),
        });

        setMessage({ type: 'success', text: finalSuccessMsg });
        fetchPortfolio();
      } else {
        setMessage({ type: 'error', text: 'Upload failed. Please choose a valid image file.' });
      }
    } catch (err) {
      setMessage({ type: 'error', text: 'Connection failed during photo upload.' });
    } finally {
      setIsLoading(false);
    }
  };

  // Achievements management
  const handleAddAchievement = async (category: 'academic' | 'coscholastic') => {
    if (!achDate || !achTitle.trim()) {
      setMessage({ type: 'error', text: 'Please fill both the date and title of the achievement.' });
      return;
    }

    setIsSaving(true);
    setMessage(null);

    const newObj = {
      id: 'ach-' + Date.now(),
      date: achDate,
      title: achTitle.trim()
    };

    const currentList = category === 'academic' 
      ? portfolio?.academicAchievementsList || [] 
      : portfolio?.coscholasticAchievementsList || [];

    // Add & sort by date wise descending
    const updatedList = [...currentList, newObj].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

    const fieldToUpdate = category === 'academic' 
      ? { academicAchievementsList: updatedList }
      : { coscholasticAchievementsList: updatedList };

    try {
      const res = await fetch('/api/portfolio/update', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          studentId: user.email,
          grade: selectedGrade,
          fields: fieldToUpdate,
        }),
      });

      if (res.ok) {
        const data = await res.json();
        setPortfolio(data);
        setAchDate('');
        setAchTitle('');
        setMessage({ type: 'success', text: `Added academic achievement successfully!` });
      }
    } catch (err) {
      console.error(err);
      setMessage({ type: 'error', text: 'Failed to add achievement.' });
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteAchievement = async (id: string, category: 'academic' | 'coscholastic') => {
    if (!isEditable) return;
    setIsSaving(true);
    setMessage(null);

    const currentList = category === 'academic' 
      ? portfolio?.academicAchievementsList || [] 
      : portfolio?.coscholasticAchievementsList || [];

    const updatedList = currentList.filter(item => item.id !== id);
    const fieldToUpdate = category === 'academic' 
      ? { academicAchievementsList: updatedList }
      : { coscholasticAchievementsList: updatedList };

    try {
      const res = await fetch('/api/portfolio/update', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          studentId: user.email,
          grade: selectedGrade,
          fields: fieldToUpdate,
        }),
      });

      if (res.ok) {
        const data = await res.json();
        setPortfolio(data);
        setMessage({ type: 'success', text: 'Achievement deleted.' });
      }
    } catch (err) {
      console.error(err);
    } finally {
      setIsSaving(false);
    }
  };

  // Portfolio completion progress
  const getProgressPercentage = () => {
    if (!portfolio) return 0;
    let scores = 0;
    let total = 8;
    
    if (portfolio.studentPhoto || portfolio.homeAddress) scores += 1;
    if (portfolio.familyPhoto) scores += 1;
    if (portfolio.favoriteSubject || portfolio.favoriteTeacher) scores += 1;
    if (portfolio.dreamCareer || portfolio.academicGoal) scores += 1;
    if ((portfolio.academicAchievementsList || []).length > 0 || (portfolio.coscholasticAchievementsList || []).length > 0) scores += 1;
    if (portfolio.hardAtFirst || portfolio.strategyUsed) scores += 1;
    if (portfolio.proudestAchievement || portfolio.taughtSomeoneElse) scores += 1;
    if (portfolio.approvedByTeacher) scores += 1;

    return Math.round((scores / total) * 100);
  };

  const calculatedProgress = getProgressPercentage();

  return (
    <div className="h-screen w-screen flex flex-col bg-slate-50 overflow-hidden font-sans text-slate-800">
      
      {/* Mobile Header bar */}
      <div className="flex md:hidden items-center justify-between px-4 py-3 bg-white border-b border-slate-200 shrink-0 z-30 select-none shadow-sm">
        <div className="flex items-center gap-2">
          <button
            onClick={() => setIsSidebarOpen(true)}
            className="p-1.5 hover:bg-slate-100 rounded-lg text-slate-600 cursor-pointer"
          >
            <Menu className="h-5 w-5" />
          </button>
          <span className="text-xs font-bold uppercase tracking-tight text-slate-800">VAV Student Portal</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-[10px] uppercase font-extrabold bg-sky-50 text-sky-700 px-2 py-0.5 rounded-full">
            Grade {user.grade}
          </span>
        </div>
      </div>

      <div className="flex flex-1 min-h-0 overflow-hidden relative">
        
        {/* Sidebar */}
        <aside
          className={`fixed inset-y-0 left-0 z-50 h-full w-64 bg-white border-r border-slate-200 flex flex-col shrink-0 overflow-hidden transform transition-transform duration-300 md:static md:translate-x-0 ${
            isSidebarOpen ? 'translate-x-0' : '-translate-x-full'
          }`}
          id="student-sidebar"
        >
          {/* Brand */}
          <div className="p-4 border-b border-slate-100 bg-gradient-to-tr from-sky-50 to-indigo-50 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="h-8 w-8 bg-sky-500 text-white rounded-lg flex items-center justify-center font-bold text-lg shadow-sm">
                V
              </div>
              <div>
                <h1 className="text-xs font-black uppercase tracking-wider text-slate-800">VAV International</h1>
                <p className="text-[9px] font-bold text-sky-600">Student CRM System</p>
              </div>
            </div>
            <button
              onClick={() => setIsSidebarOpen(false)}
              className="md:hidden p-1 bg-slate-100 rounded-md text-slate-500 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Sidebar Menu Items */}
          <nav className="flex-1 overflow-y-auto p-3 space-y-1 bg-white">
            {sidebarItems.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  onClick={() => {
                    setActiveTab(item.id);
                    setIsSidebarOpen(false);
                    setMessage(null);
                  }}
                  className={`w-full flex items-center gap-3 px-3 py-2 text-xs font-bold rounded-xl transition duration-150 cursor-pointer text-left ${
                    activeTab === item.id
                      ? 'bg-sky-50 text-sky-600 border border-sky-100/40 shadow-xs'
                      : 'text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <Icon className={`h-4 w-4 shrink-0 ${item.color}`} />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Student Profile Identity Section */}
          <div className="p-3 border-t border-slate-100 bg-white shrink-0">
            <div className="flex items-center gap-2 p-2 bg-slate-50 rounded-xl mb-2">
              <div className="h-8 w-8 bg-indigo-500 text-white rounded-full flex items-center justify-center font-bold text-xs uppercase shadow-sm">
                {user.name.slice(0, 2)}
              </div>
              <div className="overflow-hidden">
                <p className="text-[11px] font-bold text-slate-700 truncate">{user.name}</p>
                <p className="text-[9px] text-slate-400 font-mono truncate">Roll: #{user.rollNumber || '301'}</p>
              </div>
            </div>

            <button
              onClick={onLogout}
              className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-red-600 bg-red-50 hover:bg-red-100 rounded-xl transition cursor-pointer"
            >
              <LogOut className="h-4 w-4" />
              <span>Sign Out</span>
            </button>
          </div>
        </aside>

        {/* Backdrop for Mobile */}
        {isSidebarOpen && (
          <div
            onClick={() => setIsSidebarOpen(false)}
            className="fixed inset-0 bg-slate-900/30 backdrop-blur-xs z-40 md:hidden"
          />
        )}

        {/* Main Content Area */}
        <main className="flex-1 overflow-y-auto p-4 md:p-8 max-w-5xl">
          
          {/* Header Controls (Timeline selection & User details) */}
          <header className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 mb-6 bg-white p-4 rounded-2xl border border-slate-100 shadow-xs">
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-bold text-slate-900">Hello, {user.name}!</h2>
                <span className="bg-sky-100 text-sky-800 px-2 py-0.5 rounded-full text-[9px] font-bold uppercase">
                  Class {user.grade}-{user.section || 'A'}
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">Toggle historic grade archives here:</p>
            </div>

            {/* Timelines tabs for standard grades */}
            <div className="flex items-center bg-slate-100 rounded-xl p-1 gap-1">
              {(['3', '4', '5'] as const).map((g) => (
                <button
                  key={g}
                  onClick={() => setSelectedGrade(g)}
                  className={`px-3 py-1.5 text-xs font-bold rounded-lg transition duration-150 cursor-pointer ${
                    selectedGrade === g
                      ? 'bg-sky-500 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-800 hover:bg-slate-200'
                  }`}
                >
                  Grade {g}
                </button>
              ))}
            </div>
          </header>

          {/* If looking at past grades, show notice */}
          {!isEditable && (
            <div className="mb-6 p-3 bg-amber-50 border border-amber-200 text-amber-800 rounded-xl text-xs flex items-center gap-2">
              <Clock className="h-4 w-4 shrink-0" />
              <span>You are viewing Grade {selectedGrade} history. Past records are saved and sealed as Read-Only.</span>
            </div>
          )}

          {/* Feedback & Saving Notifications */}
          {message && (
            <div
              className={`mb-6 p-3 rounded-xl text-xs border flex items-center gap-2.5 ${
                message.type === 'success'
                  ? 'bg-emerald-50 border-emerald-100 text-emerald-800'
                  : 'bg-red-50 border-red-100 text-red-800'
              }`}
            >
              <Sparkles className="h-4 w-4 text-emerald-600 shrink-0" />
              <span>{message.text}</span>
            </div>
          )}

          {isLoading && (
            <div className="mb-6 p-3 bg-slate-100 text-slate-500 text-xs rounded-xl flex items-center gap-2 animate-pulse">
              <span className="animate-spin h-3 w-3 border-2 border-slate-500 border-t-transparent rounded-full" />
              <span>Refreshing card files...</span>
            </div>
          )}

          {/* Pages Canvas */}
          <AnimatePresence mode="wait">
            
            {/* 1. Dashboard Page */}
            {activeTab === 1 && (
              <motion.div
                initial={{ opacity: 0, y: 5 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -5 }}
                className="space-y-6 text-left"
              >
                {/* Intro Bento Grid */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  
                  {/* Completeness metrics */}
                  <div className="bg-white p-6 rounded-3xl border border-slate-100 shadow-xs flex flex-col justify-between">
                    <div>
                      <h3 className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Portfolio Completion</h3>
                      <div className="flex items-baseline mt-2">
                        <span className="text-4xl font-extrabold text-slate-800">{calculatedProgress}</span>
                        <span className="text-sm font-bold text-slate-400 ml-1">%</span>
                      </div>
                    </div>
                    <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden mt-4">
                      <div className="bg-sky-500 h-full" style={{ width: `${calculatedProgress}%` }} />
                    </div>
                  </div>

                  {/* Quick Profile Overview */}
                  <div className="bg-white p-6 rounded-3xl border border-slate-100 shadow-xs flex flex-col justify-between">
                    <div>
                      <h3 className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Quick Profile Card</h3>
                      <div className="flex items-center gap-4 mt-3">
                        {studentPhoto ? (
                          <img
                            src={studentPhoto}
                            alt="Student profile"
                            className="h-12 w-12 rounded-full object-cover border border-slate-200"
                            referrerPolicy="no-referrer"
                          />
                        ) : (
                          <div className="h-12 w-12 bg-sky-100 text-sky-600 rounded-full flex items-center justify-center font-bold text-lg">
                            {user.name.slice(0,1)}
                          </div>
                        )}
                        <div className="overflow-hidden">
                          <p className="text-sm font-bold text-slate-800 truncate">{user.name}</p>
                          <p className="text-xs text-slate-500 truncate">
                            {homeAddress ? homeAddress.slice(0, 45) + '...' : 'Address not registered yet.'}
                          </p>
                        </div>
                      </div>
                    </div>
                    <button
                      onClick={() => setActiveTab(2)}
                      className="mt-4 text-xs font-bold text-sky-600 flex items-center gap-1 hover:text-sky-700 pointer-events-auto"
                    >
                      <span>Update profile card</span>
                      <ArrowRight className="h-3 w-3" />
                    </button>
                  </div>

                  {/* Download Section CTA Card */}
                  <div className="bg-gradient-to-tr from-indigo-950 to-slate-900 text-white p-6 rounded-3xl flex flex-col justify-between relative overflow-hidden shadow-xs border border-indigo-950">
                    <div className="absolute top-0 right-0 w-24 h-24 bg-indigo-500/10 rounded-full blur-xl pointer-events-none" />
                    <div>
                      <h3 className="text-[10px] font-bold text-indigo-300 uppercase tracking-wider">Academics Export</h3>
                      <p className="text-xs font-extrabold text-white mt-1.5 flex items-center gap-1.5">
                        <DownloadCloud className="h-4 w-4 text-emerald-400 shrink-0" />
                        Download Portfolio PDF
                      </p>
                      <p className="text-[10px] text-slate-300 mt-2 leading-relaxed">
                        Compile a multi-page PDF document representing your full profile, achievements, and reflections.
                      </p>
                    </div>
                    <button
                      onClick={() => {
                        setActiveTab(10);
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      }}
                      className="mt-4 text-xs font-extrabold text-emerald-400 flex items-center gap-1.5 hover:text-emerald-300 transition-all text-left cursor-pointer"
                    >
                      <span>Enter Download Area</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>

                </div>

                {/* Subsections Previews */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  
                  {/* Goals Panel */}
                  <div className="bg-white p-6 rounded-3xl border border-slate-100 shadow-xs">
                    <h3 className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-3">Goal and Ambition</h3>
                    <div className="space-y-2 text-xs">
                      <div>
                        <span className="text-slate-400 font-bold block">My Dream Ambition:</span>
                        <p className="text-slate-700 font-semibold mt-0.5">{dreamCareer || "No dream recorded yet. Write your goal dream careers under goals tab!"}</p>
                      </div>
                      <div>
                        <span className="text-slate-400 font-bold block">Academic Target:</span>
                        <p className="text-slate-700 font-semibold mt-0.5">{academicGoal || "Academic targets are empty."}</p>
                      </div>
                    </div>
                    <button
                      onClick={() => setActiveTab(5)}
                      className="text-xs text-amber-600 font-semibold flex items-center gap-1 mt-3 hover:text-amber-700"
                    >
                      <span>View & Adjust Goals</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  {/* Highlights Summary */}
                  <div className="bg-white p-6 rounded-3xl border border-slate-100 shadow-xs">
                    <h3 className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-3">Latest Achievements</h3>
                    {((portfolio?.academicAchievementsList || []).length === 0 && (portfolio?.coscholasticAchievementsList || []).length === 0) ? (
                      <p className="text-xs text-slate-400 leading-normal">No achievements logged. Log your scholastic & co-scholastic honors so the VAV faculty logs of school days shine!</p>
                    ) : (
                      <div className="space-y-2">
                        {[(portfolio?.academicAchievementsList || [])[0], (portfolio?.coscholasticAchievementsList || [])[0]].filter(Boolean).map((ach, idx) => (
                          <div key={idx} className="flex gap-2 items-center bg-slate-50 p-2 rounded-xl text-xs">
                            <Calendar className="h-3.5 w-3.5 text-yellow-500" />
                            <div className="overflow-hidden">
                              <p className="font-bold text-slate-700 truncate">{ach?.title}</p>
                              <p className="text-[10px] text-slate-400">{ach?.date}</p>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                    <button
                      onClick={() => setActiveTab(6)}
                      className="text-xs text-yellow-600 font-semibold flex items-center gap-1 mt-3 hover:text-yellow-700"
                    >
                      <span>View Achievement Wall</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
                {/* Google Sync */}
                <div className="bg-white p-6 rounded-3xl border border-slate-100 shadow-xs text-left">
                  <div className="mb-4">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">🔗 Google Drive Sync Center</h4>
                    <p className="text-xs text-slate-500 mt-1">
                      Link your student profile directly to Google Drive folder structures to back up photos automatically into Google Sheets.
                    </p>
                  </div>
                  <WorkspaceSyncPanel />
                </div>
              </motion.div>
            )}

            {/* 2. About Me Page */}
            {activeTab === 2 && (
              <motion.div
                initial={{ opacity: 0, scale: 0.99 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0 }}
                className="bg-white p-6 md:p-8 rounded-3xl border border-slate-100 shadow-xs space-y-6 text-left"
              >
                <div className="border-b border-slate-100 pb-4">
                  <h3 className="text-lg font-extrabold text-slate-900">👤 About Me</h3>
                  <p className="text-xs text-slate-400 mt-0.5">Tell VAV administrators about your contact points & uploads.</p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  
                  {/* Photo upload column */}
                  <div className="space-y-4 flex flex-col items-center p-4 border border-slate-100 rounded-2xl bg-slate-50/50">
                    <h4 className="text-xs font-bold text-slate-500 uppercase tracking-widest text-center">Student Portrait</h4>
                    {studentPhoto ? (
                      <div className="relative group">
                        <img
                          src={studentPhoto}
                          alt="Student"
                          className="h-32 w-32 rounded-full object-cover border-2 border-white shadow-md"
                          referrerPolicy="no-referrer"
                        />
                        {isEditable && (
                          <button
                            onClick={() => setStudentPhoto('')}
                            className="absolute -top-1 -right-1 bg-red-500 text-white p-1 rounded-full text-xs hover:bg-red-600 transition shadow cursor-pointer"
                            title="Remove Photo"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    ) : (
                      <div className="h-32 w-32 bg-slate-100 rounded-full border-2 border-dashed border-slate-300 flex flex-col justify-center items-center text-slate-400 text-center p-2">
                        <UploadCloud className="h-6 w-6 text-slate-400 mb-1" />
                        <span className="text-[10px] font-bold">No photo yet</span>
                      </div>
                    )}
                    
                    {isEditable && (
                      <div className="w-full">
                        <label className="block w-full text-center py-2 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-bold rounded-xl transition cursor-pointer select-none">
                          <input
                            type="file"
                            accept="image/*"
                            onChange={(e) => handlePhotoUpload(e, 'studentPhoto')}
                            className="hidden"
                          />
                          <span>Upload Photo</span>
                        </label>
                        <p className="text-[9px] text-slate-400 text-center mt-1">Accepts PNG/JPG format up to 5MB.</p>
                      </div>
                    )}
                  </div>

                  {/* Form fields column */}
                  <div className="md:col-span-2 space-y-4">
                    <div>
                      <label className="block text-xs font-bold text-slate-600 mb-1">Home Address</label>
                      <textarea
                        disabled={!isEditable}
                        value={homeAddress}
                        onChange={(e) => setHomeAddress(e.target.value)}
                        placeholder="Type your current complete flat address, city name and postcodes..."
                        rows={2}
                        className="w-full rounded-xl border border-slate-200 p-2.5 text-xs focus:ring-2 focus:ring-sky-400/40 focus:border-sky-500 outline-none text-slate-700"
                      />
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-bold text-slate-600 mb-1">Father's Name</label>
                        <input
                          disabled={!isEditable}
                          type="text"
                          value={fatherName}
                          onChange={(e) => setFatherName(e.target.value)}
                          placeholder="Fathers full name"
                          className="w-full rounded-xl border border-slate-200 p-2.5 text-xs text-slate-700 focus:outline-sky-400"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-slate-600 mb-1">Father's Contact Number</label>
                        <input
                          disabled={!isEditable}
                          type="tel"
                          value={fatherContact}
                          onChange={(e) => setFatherContact(e.target.value)}
                          placeholder="Fathers dial code"
                          className="w-full rounded-xl border border-slate-200 p-2.5 text-xs text-slate-700 focus:outline-sky-400"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-slate-600 mb-1">Mother's Name</label>
                        <input
                          disabled={!isEditable}
                          type="text"
                          value={motherName}
                          onChange={(e) => setMotherName(e.target.value)}
                          placeholder="Mothers full name"
                          className="w-full rounded-xl border border-slate-200 p-2.5 text-xs text-slate-700 focus:outline-sky-400"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-slate-600 mb-1">Mother's Contact Number</label>
                        <input
                          disabled={!isEditable}
                          type="tel"
                          value={motherContact}
                          onChange={(e) => setMotherContact(e.target.value)}
                          placeholder="Mothers dial code"
                          className="w-full rounded-xl border border-slate-200 p-2.5 text-xs text-slate-700 focus:outline-sky-400"
                        />
                      </div>
                    </div>
                  </div>
                </div>

                {isEditable && (
                  <div className="pt-4 border-t border-slate-100 flex justify-end">
                    <button
                      onClick={handleSaveFields}
                      disabled={isSaving}
                      className="px-6 py-2.5 bg-indigo-600 text-white text-xs font-bold rounded-xl hover:bg-indigo-700 transition cursor-pointer"
                    >
                      {isSaving ? 'Saving profile card...' : 'Save Profile Changes'}
                    </button>
                  </div>
                )}
              </motion.div>
            )}

            {/* 3. My Family Page */}
            {activeTab === 3 && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="bg-white p-6 md:p-8 rounded-3xl border border-slate-100 shadow-xs space-y-6 text-left"
              >
                <div className="border-b border-slate-100 pb-4">
                  <h3 className="text-lg font-extrabold text-slate-900">👨‍👩‍👧‍👦 My Family</h3>
                  <p className="text-xs text-slate-400 mt-0.5">Let's treasure nice moments together in this journal portal.</p>
                </div>

                <div className="max-w-xl mx-auto flex flex-col items-center space-y-6">
                  {familyPhoto ? (
                    <div className="bg-slate-50 p-4 rounded-3xl border border-slate-100 shadow-md">
                      <div className="relative group overflow-hidden rounded-2xl bg-white p-2 shadow-xs border border-slate-100">
                        <img
                          src={familyPhoto}
                          alt="Family collage"
                          className="w-full max-h-[350px] object-cover rounded-xl"
                          referrerPolicy="no-referrer"
                        />
                        {isEditable && (
                          <button
                            onClick={() => setFamilyPhoto('')}
                            className="absolute top-4 right-4 bg-red-500 text-white p-1.5 rounded-full text-xs hover:bg-red-600 transition shadow cursor-pointer"
                            title="Remove family photo"
                          >
                            <X className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                      <p className="text-center font-bold text-xs text-slate-500 mt-3 font-serif italic">"My Loving Family"</p>
                    </div>
                  ) : (
                    <div className="w-full h-64 bg-slate-50 border-2 border-dashed border-slate-200 rounded-3xl flex flex-col justify-center items-center text-center p-6 text-slate-400">
                      <Users2 className="h-10 w-10 text-slate-300 stroke-1 mb-2" />
                      <p className="text-xs font-bold">No Family Photo uploaded yet.</p>
                      <p className="text-[11px] text-slate-400 mt-1 max-w-xs leading-normal">Upload a nice JPEG group image containing parents or siblings.</p>
                    </div>
                  )}

                  {isEditable && (
                    <div className="w-64 pt-2">
                      <label className="block w-full text-center py-2.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-xs font-bold rounded-xl transition cursor-pointer select-none">
                        <input
                          type="file"
                          accept="image/*"
                          onChange={(e) => handlePhotoUpload(e, 'familyPhoto')}
                          className="hidden"
                        />
                        <span>Upload Family Portrait</span>
                      </label>
                    </div>
                  )}
                </div>
              </motion.div>
            )}

            {/* 4. My Favorites Page */}
            {activeTab === 4 && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="bg-white p-6 md:p-8 rounded-3xl border border-slate-100 shadow-xs space-y-6 text-left"
              >
                <div className="border-b border-slate-100 pb-4">
                  <h3 className="text-lg font-extrabold text-slate-900">💖 My Favorites</h3>
                  <p className="text-xs text-slate-400 mt-0.5">Let's log your custom favorite choices and metric specs.</p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  
                  {/* Subject and Teacher details */}
                  <div className="space-y-4">
                    <h4 className="text-xs font-bold text-slate-400 uppercase tracking-widest border-b pb-1">Pre-school Favorites</h4>
                    
                    <div>
                      <label className="block text-xs font-bold text-slate-600 mb-1">Favorite Subject</label>
                      <input
                        disabled={!isEditable}
                        type="text"
                        value={favoriteSubject}
                        onChange={(e) => setFavoriteSubject(e.target.value)}
                        placeholder="e.g. Mathematics, Science or English Art"
                        className="w-full rounded-xl border border-slate-200 p-2.5 text-xs text-slate-700 focus:outline-sky-400"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-600 mb-1">Favorite Teacher</label>
                      <input
                        disabled={!isEditable}
                        type="text"
                        value={favoriteTeacher}
                        onChange={(e) => setFavoriteTeacher(e.target.value)}
                        placeholder="e.g. Mrs. Clara, Mr. Sonaa"
                        className="w-full rounded-xl border border-slate-200 p-2.5 text-xs text-slate-700 focus:outline-sky-400"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-600 mb-1">Favorite Sport or Game</label>
                      <input
                        disabled={!isEditable}
                        type="text"
                        value={favoriteSports}
                        onChange={(e) => setFavoriteSports(e.target.value)}
                        placeholder="e.g. Football, Chess, Badminton"
                        className="w-full rounded-xl border border-slate-200 p-2.5 text-xs text-slate-700 focus:outline-sky-400"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-600 mb-1">Favorite Food</label>
                      <input
                        disabled={!isEditable}
                        type="text"
                        value={favoriteFood}
                        onChange={(e) => setFavoriteFood(e.target.value)}
                        placeholder="e.g. Dosa, Paneer, Biryani"
                        className="w-full rounded-xl border border-slate-200 p-2.5 text-xs text-slate-700 focus:outline-sky-400"
                      />
                    </div>
                  </div>

                  {/* Hobbies and physical stats */}
                  <div className="space-y-4">
                    <h4 className="text-xs font-bold text-slate-400 uppercase tracking-widest border-b pb-1">Hobbies & Metrics</h4>

                    <div>
                      <label className="block text-xs font-bold text-slate-600 mb-1">My Hobbies</label>
                      <input
                        disabled={!isEditable}
                        type="text"
                        value={hobbiesText}
                        onChange={(e) => setHobbiesText(e.target.value)}
                        placeholder="e.g. Reading, drawing, playing guitar, gardening"
                        className="w-full rounded-xl border border-slate-200 p-2.5 text-xs text-slate-700 focus:outline-sky-400"
                      />
                    </div>

                    <div className="grid grid-cols-3 gap-2">
                      <div>
                        <label className="block text-xs font-bold text-slate-600 mb-1">Age</label>
                        <input
                          disabled={!isEditable}
                          type="text"
                          value={studentAge}
                          onChange={(e) => setStudentAge(e.target.value)}
                          placeholder="e.g. 9 Years"
                          className="w-full rounded-xl border border-slate-200 p-2.5 text-xs text-slate-700 focus:outline-sky-400"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-slate-600 mb-1">Height</label>
                        <input
                          disabled={!isEditable}
                          type="text"
                          value={studentHeight}
                          onChange={(e) => setStudentHeight(e.target.value)}
                          placeholder="e.g. 132 cm"
                          className="w-full rounded-xl border border-slate-200 p-2.5 text-xs text-slate-700 focus:outline-sky-400"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-slate-600 mb-1">Weight</label>
                        <input
                          disabled={!isEditable}
                          type="text"
                          value={studentWeight}
                          onChange={(e) => setStudentWeight(e.target.value)}
                          placeholder="e.g. 28 kg"
                          className="w-full rounded-xl border border-slate-200 p-2.5 text-xs text-slate-700 focus:outline-sky-400"
                        />
                      </div>
                    </div>
                  </div>
                </div>

                {isEditable && (
                  <div className="pt-4 border-t border-slate-100 flex justify-end">
                    <button
                      onClick={handleSaveFields}
                      disabled={isSaving}
                      className="px-6 py-2.5 bg-pink-500 text-white text-xs font-bold rounded-xl hover:bg-pink-600 transition cursor-pointer"
                    >
                      {isSaving ? 'Saving favorites...' : 'Save Favorites Changes'}
                    </button>
                  </div>
                )}
              </motion.div>
            )}

            {/* 5. Goals & Habits Page */}
            {activeTab === 5 && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="bg-white p-6 md:p-8 rounded-3xl border border-slate-100 shadow-xs space-y-6 text-left"
              >
                <div className="border-b border-slate-100 pb-4">
                  <h3 className="text-lg font-extrabold text-slate-900">🎯 Goals & Ambitions</h3>
                  <p className="text-xs text-slate-400 mt-0.5">Let's plot key targets and track daily action behaviors.</p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-8 divide-y md:divide-y-0 md:divide-x divide-slate-100">
                  
                  {/* Left Side: Goals & Ambitions */}
                  <div className="space-y-4 pb-4 md:pb-0 md:pr-4">
                    <h3 className="text-sm font-bold text-indigo-700 flex items-center gap-1.5 font-display mb-3">
                      <span className="p-1 bg-indigo-50 text-indigo-600 rounded">🚀</span>
                      My Goal and Ambition
                    </h3>

                    <div>
                      <label className="block text-xs font-bold text-slate-600 mb-1">My dream is to become a...</label>
                      <textarea
                        disabled={!isEditable}
                        value={dreamCareer}
                        onChange={(e) => setDreamCareer(e.target.value)}
                        placeholder="Write your career aspiration (e.g. doctor, space scientist)..."
                        rows={2}
                        className="w-full rounded-xl border border-slate-200 p-2.5 text-xs text-slate-700 focus:outline-indigo-500"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-600 mb-1">My academic goal of the year...</label>
                      <textarea
                        disabled={!isEditable}
                        value={academicGoal}
                        onChange={(e) => setAcademicGoal(e.target.value)}
                        placeholder="e.g. Score higher stars in Math workbook times and master multi-digit divisions."
                        rows={3}
                        className="w-full rounded-xl border border-slate-200 p-2.5 text-xs text-slate-700 focus:outline-indigo-500"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-600 mb-1">My personal goal...</label>
                      <textarea
                        disabled={!isEditable}
                        value={personalGoal}
                        onChange={(e) => setPersonalGoal(e.target.value)}
                        placeholder="e.g. Help my mother wash plates after dinner and sleep early at 9 PM."
                        rows={2}
                        className="w-full rounded-xl border border-slate-200 p-2.5 text-xs text-slate-700 focus:outline-indigo-500"
                      />
                    </div>
                  </div>

                  {/* Right Side: Habits tracker */}
                  <div className="space-y-4 pt-4 md:pt-0 md:pl-8">
                    <h3 className="text-sm font-bold text-amber-700 flex items-center gap-1.5 font-display mb-3">
                      <span className="p-1 bg-amber-50 text-amber-600 rounded">⚡</span>
                      Habits to Develop & Correct
                    </h3>

                    <div>
                      <h4 className="text-xs font-bold text-slate-700 mb-2">🌱 Habits to develop to achieve my goal:</h4>
                      <div className="space-y-2">
                        <input
                          disabled={!isEditable}
                          type="text"
                          value={habitDev1}
                          onChange={(e) => setHabitDev1(e.target.value)}
                          placeholder="Habit 1: e.g. Revise day sheets for 20 minutes daily"
                          className="w-full rounded-xl border border-slate-200 p-2.5 text-xs text-slate-700 focus:outline-amber-500"
                        />
                        <input
                          disabled={!isEditable}
                          type="text"
                          value={habitDev2}
                          onChange={(e) => setHabitDev2(e.target.value)}
                          placeholder="Habit 2: e.g. Ask three doubt queries during science class"
                          className="w-full rounded-xl border border-slate-200 p-2.5 text-xs text-slate-700 focus:outline-amber-500"
                        />
                      </div>
                    </div>

                    <div>
                      <h4 className="text-xs font-bold text-slate-700 mb-2">🛑 Habits to correct/alter to help achieve my goal:</h4>
                      <div className="space-y-2">
                        <input
                          disabled={!isEditable}
                          type="text"
                          value={habitCorr1}
                          onChange={(e) => setHabitCorr1(e.target.value)}
                          placeholder="Habit 1: e.g. Stop watching television after 8 o'clock"
                          className="w-full rounded-xl border border-slate-200 p-2.5 text-xs text-slate-700 focus:outline-amber-500"
                        />
                        <input
                          disabled={!isEditable}
                          type="text"
                          value={habitCorr2}
                          onChange={(e) => setHabitCorr2(e.target.value)}
                          placeholder="Habit 2: e.g. Stop getting distracted while doing homework worksheets."
                          className="w-full rounded-xl border border-slate-200 p-2.5 text-xs text-slate-700 focus:outline-amber-500"
                        />
                      </div>
                    </div>
                  </div>
                </div>

                {isEditable && (
                  <div className="pt-4 border-t border-slate-100 flex justify-end">
                    <button
                      onClick={handleSaveFields}
                      disabled={isSaving}
                      className="px-6 py-2.5 bg-amber-500 text-white text-xs font-bold rounded-xl hover:bg-amber-600 transition cursor-pointer"
                    >
                      {isSaving ? 'Saving goals...' : 'Save Goals & Habits'}
                    </button>
                  </div>
                )}
              </motion.div>
            )}

            {/* 6. My Achievements Page */}
            {activeTab === 6 && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="bg-white p-6 md:p-8 rounded-3xl border border-slate-100 shadow-xs space-y-6 text-left"
              >
                <div className="border-b border-slate-100 pb-4">
                  <h3 className="text-lg font-extrabold text-slate-900">🏆 Achievement Timeline</h3>
                  <p className="text-xs text-slate-400 mt-0.5">List scholastic prizes, sports awards, and certificates.</p>
                </div>

                {/* Main achievement add row */}
                {isEditable && (
                  <div className="p-4 bg-slate-50/70 border border-slate-100 rounded-2xl space-y-3">
                    <h4 className="text-xs font-bold text-slate-700 uppercase tracking-widest flex items-center gap-1.5">
                      <Plus className="h-4 w-4 text-emerald-600" /> Log New Milestone Achievement
                    </h4>
                    <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                      <div>
                        <input
                          type="date"
                          value={achDate}
                          onChange={(e) => setAchDate(e.target.value)}
                          className="w-full rounded-xl border border-slate-200 p-2 text-xs text-slate-600 focus:outline-sky-400"
                        />
                      </div>
                      <div className="md:col-span-2">
                        <input
                          type="text"
                          value={achTitle}
                          onChange={(e) => setAchTitle(e.target.value)}
                          placeholder="e.g. First prize in Inter-School Story Writing competition"
                          className="w-full rounded-xl border border-slate-200 p-2 text-xs text-slate-700 focus:outline-sky-400"
                        />
                      </div>
                      <div>
                        <select
                          value={achCategory}
                          onChange={(e: any) => setAchCategory(e.target.value)}
                          className="w-full rounded-xl border border-slate-200 p-2 text-xs text-slate-600 focus:outline-sky-400 bg-white"
                        >
                          <option value="academic">Academic Achievement</option>
                          <option value="coscholastic">Co-Scholastic Achievement</option>
                        </select>
                      </div>
                    </div>
                    <button
                      onClick={() => handleAddAchievement(achCategory)}
                      disabled={isSaving}
                      className="py-1.5 px-4 bg-emerald-600 text-white text-xs font-bold rounded-xl hover:bg-emerald-700 cursor-pointer"
                    >
                      {isSaving ? 'Saving...' : 'Add Award to Journal Timeline'}
                    </button>
                  </div>
                )}

                {/* Timelines split list */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2">
                  
                  {/* Left Column: Academic Achievements */}
                  <div className="space-y-4">
                    <h4 className="text-xs font-bold text-indigo-700 uppercase tracking-widest border-b border-indigo-100 pb-2">
                      🎓 Academic Achievements
                    </h4>
                    
                    {(portfolio?.academicAchievementsList || []).length === 0 ? (
                      <p className="text-xs text-slate-400 bg-slate-50/50 p-4 rounded-xl text-center">
                        No academic timeline logs yet.
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {(portfolio?.academicAchievementsList || []).map((item) => (
                          <div key={item.id} className="p-3.5 border border-slate-100/80 bg-slate-50/50 hover:bg-slate-50 rounded-2xl flex justify-between items-center text-xs">
                            <div>
                              <span className="text-[10px] bg-indigo-50 text-indigo-700 px-2 py-0.5 rounded font-mono font-bold block w-max mb-1">
                                {item.date}
                              </span>
                              <p className="font-bold text-slate-800">{item.title}</p>
                            </div>
                            {isEditable && (
                              <button
                                onClick={() => handleDeleteAchievement(item.id, 'academic')}
                                className="p-1 hover:bg-red-50 text-red-500 rounded transition cursor-pointer"
                                title="Remove item"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Right Column: Coscholastic Achievements */}
                  <div className="space-y-4">
                    <h4 className="text-xs font-bold text-amber-700 uppercase tracking-widest border-b border-amber-100 pb-2">
                      🎨 Co-Scholastic Achievements
                    </h4>

                    {(portfolio?.coscholasticAchievementsList || []).length === 0 ? (
                      <p className="text-xs text-slate-400 bg-slate-50/50 p-4 rounded-xl text-center">
                        No co-scholastic timeline logs yet.
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {(portfolio?.coscholasticAchievementsList || []).map((item) => (
                          <div key={item.id} className="p-3.5 border border-slate-100/80 bg-slate-50/50 hover:bg-slate-50 rounded-2xl flex justify-between items-center text-xs">
                            <div>
                              <span className="text-[10px] bg-amber-50 text-amber-700 px-2 py-0.5 rounded font-mono font-bold block w-max mb-1">
                                {item.date}
                              </span>
                              <p className="font-bold text-slate-800">{item.title}</p>
                            </div>
                            {isEditable && (
                              <button
                                onClick={() => handleDeleteAchievement(item.id, 'coscholastic')}
                                className="p-1 hover:bg-red-50 text-red-500 rounded transition cursor-pointer"
                                title="Remove item"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </motion.div>
            )}

            {/* 7. My Reflections Page */}
            {activeTab === 7 && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="bg-white p-6 md:p-8 rounded-3xl border border-slate-100 shadow-xs space-y-6 text-left"
              >
                <div className="border-b border-slate-100 pb-4">
                  <h3 className="text-lg font-extrabold text-slate-900">📖 My Reflections</h3>
                  <p className="text-xs text-slate-400 mt-0.5">Let's look back on challenges, methods, and feelings.</p>
                </div>

                <div className="space-y-5">
                  <div className="p-4 bg-teal-50/40 border border-teal-100/50 rounded-2xl text-xs text-teal-800">
                    📚 <strong>Growth Mindset:</strong> Reflecting on things that feel heavy or hard is the best mechanism to gain self-belief. Describe how you overcame roadblocks index!
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-600 mb-1">Something that was hard at first...</label>
                    <textarea
                      disabled={!isEditable}
                      value={hardAtFirst}
                      onChange={(e) => setHardAtFirst(e.target.value)}
                      placeholder="e.g. Solving long fractions or remembering standard Sanskrit vocabulary terms..."
                      rows={3}
                      className="w-full rounded-xl border border-slate-200 p-2.5 text-xs text-slate-700 focus:outline-teal-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-600 mb-1">The strategy I used to get past it...</label>
                    <textarea
                      disabled={!isEditable}
                      value={strategyUsed}
                      onChange={(e) => setStrategyUsed(e.target.value)}
                      placeholder="e.g. I drew small chocolate blocks to visualize values and sat for reviews with Mrs. Clara."
                      rows={3}
                      className="w-full rounded-xl border border-slate-200 p-2.5 text-xs text-slate-700 focus:outline-teal-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-600 mb-1">How I feel about it now...</label>
                    <textarea
                      disabled={!isEditable}
                      value={feelAboutItNow}
                      onChange={(e) => setFeelAboutItNow(e.target.value)}
                      placeholder="e.g. Extremely proud and happy! Now fractions are simple and let me solve fast!"
                      rows={2}
                      className="w-full rounded-xl border border-slate-200 p-2.5 text-xs text-slate-700 focus:outline-teal-500"
                    />
                  </div>
                </div>

                {isEditable && (
                  <div className="pt-4 border-t border-slate-100 flex justify-end">
                    <button
                      onClick={handleSaveFields}
                      disabled={isSaving}
                      className="px-6 py-2.5 bg-teal-600 text-white text-xs font-bold rounded-xl hover:bg-teal-700 transition cursor-pointer"
                    >
                      {isSaving ? 'Saving reflections...' : 'Save Reflections'}
                    </button>
                  </div>
                )}
              </motion.div>
            )}

            {/* 8. End of Term Review Page */}
            {activeTab === 8 && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="bg-white p-6 md:p-8 rounded-3xl border border-slate-100 shadow-xs space-y-6 text-left"
              >
                <div className="border-b border-slate-100 pb-4">
                  <h3 className="text-lg font-extrabold text-slate-900">🏁 End of Term Review</h3>
                  <p className="text-xs text-slate-400 mt-0.5">Let's summarize key surprises or acts of teaching this class.</p>
                </div>

                <div className="space-y-5">
                  
                  <div>
                    <label className="block text-xs font-bold text-slate-600 mb-1">Proudest Achievement</label>
                    <textarea
                      disabled={!isEditable}
                      value={proudestAchievement}
                      onChange={(e) => setProudestAchievement(e.target.value)}
                      placeholder="e.g. Memorizing all Multiplication tables up to 15 or making a working model of a solar windmill."
                      rows={3}
                      className="w-full rounded-xl border border-slate-200 p-2.5 text-xs text-slate-700 focus:outline-purple-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-600 mb-1">One thing I taught someone else</label>
                    <textarea
                      disabled={!isEditable}
                      value={taughtSomeoneElse}
                      onChange={(e) => setTaughtSomeoneElse(e.target.value)}
                      placeholder="e.g. I showed my desk peer Aarav how to fold clean origami paper planes that glide further."
                      rows={3}
                      className="w-full rounded-xl border border-slate-200 p-2.5 text-xs text-slate-700 focus:outline-purple-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-600 mb-1">Biggest surprise this term</label>
                    <textarea
                      disabled={!isEditable}
                      value={biggestSurprise}
                      onChange={(e) => setBiggestSurprise(e.target.value)}
                      placeholder="e.g. Finding out science lessons are actually extremely creative, and finding new micro creatures under our school botanical microscope!"
                      rows={3}
                      className="w-full rounded-xl border border-slate-200 p-2.5 text-xs text-slate-700 focus:outline-purple-500"
                    />
                  </div>
                </div>

                {isEditable && (
                  <div className="pt-4 border-t border-slate-100 flex justify-end">
                    <button
                      onClick={handleSaveFields}
                      disabled={isSaving}
                      className="px-6 py-2.5 bg-purple-600 text-white text-xs font-bold rounded-xl hover:bg-purple-700 transition cursor-pointer"
                    >
                      {isSaving ? 'Saving reviews...' : 'Save End-of-Term review'}
                    </button>
                  </div>
                )}
              </motion.div>
            )}

            {/* 9. Teacher Feedback Page */}
            {activeTab === 9 && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="bg-white p-6 md:p-8 rounded-3xl border border-slate-100 shadow-xs space-y-6 text-left"
              >
                <div className="border-b border-slate-100 pb-4">
                  <h3 className="text-lg font-extrabold text-slate-900">💬 Teacher's Feedback Corner</h3>
                  <p className="text-xs text-slate-400 mt-0.5">Check official reviews and support messages from VAV educators.</p>
                </div>

                <div className="space-y-4">
                  
                  {/* General status notice card */}
                  {portfolio?.approvedByTeacher ? (
                    <div className="p-4 bg-emerald-50 border border-emerald-100 rounded-2xl flex items-start gap-2.5 text-xs text-emerald-850">
                      <CheckCircle className="h-4.5 w-4.5 text-emerald-600 shrink-0 mt-0.5" />
                      <div>
                        <span className="font-bold">Portfolio Status Checked: Approved 🌟</span>
                        <p className="text-slate-600 mt-0.5 font-serif italic">"{portfolio.teacherFinalReview || 'Excellent progress overall!'}"</p>
                      </div>
                    </div>
                  ) : (
                    <div className="p-4 bg-slate-50 border border-slate-100 rounded-2xl flex items-center gap-2 text-xs text-slate-600">
                      <Clock className="h-4.5 w-4.5 text-slate-400 shrink-0" />
                      <span>The educators are currently reviewing your custom portfolio entries. Check back regularly for updates!</span>
                    </div>
                  )}

                  {/* Feedbacks timeline view (latest on top!) */}
                  <div className="space-y-4 pt-2">
                    <h4 className="text-xs font-bold text-slate-400 uppercase tracking-widest">Chronological Feedback Log</h4>
                    
                    {(!portfolio?.teacherFeedbacks || portfolio.teacherFeedbacks.length === 0) ? (
                      <p className="text-xs text-slate-400 text-center py-6 bg-slate-50/50 rounded-xl">
                        No custom feedback messages have been stamped by your teacher yet.
                      </p>
                    ) : (
                      <div className="space-y-3">
                        {/* Feedbacks listed date-wise descending (latest on top) */}
                        {[...portfolio.teacherFeedbacks]
                          .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
                          .map((msg) => (
                            <div key={msg.id} className="p-4 bg-slate-50 border border-slate-100 rounded-2xl text-xs relative overflow-hidden">
                              <div className="absolute top-0 left-0 w-1.5 h-full bg-sky-500" />
                              <div className="flex justify-between items-center mb-1 bg-white/20 p-0.5">
                                <span className="font-bold text-slate-800 text-[11px]">{msg.teacherName}</span>
                                <span className="text-[10px] text-slate-400 font-mono font-bold">
                                  {new Date(msg.date).toLocaleString()}
                                </span>
                              </div>
                              <p className="text-slate-600 leading-normal font-serif text-xs mt-1.5 whitespace-pre-wrap">
                                "{msg.text}"
                              </p>
                            </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </motion.div>
            )}

            {/* 10. Download Section Page */}
            {activeTab === 10 && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
              >
                <DownloadSection 
                  user={user} 
                  portfolio={portfolio} 
                  selectedGrade={selectedGrade} 
                  downloadHistoryList={downloadHistoryList}
                  historyLoading={historyLoading}
                  onPDFGenerated={(record) => {
                     setDownloadHistoryList(prev => [record, ...(Array.isArray(prev) ? prev : []).filter(item => item.id !== record.id)]);
                     fetchTimeline(); // Keep timeline synced
                  }}
                  onRefreshHistory={() => fetchDownloadHistory(true)}
                />
              </motion.div>
            )}

          </AnimatePresence>
        </main>
      </div>
    </div>
  );
}
