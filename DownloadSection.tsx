/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { Login } from './components/Login.tsx';
import { StudentDashboard } from './components/StudentDashboard.tsx';
import { TeacherDashboard } from './components/TeacherDashboard.tsx';
import { AdminDashboard } from './components/AdminDashboard.tsx';
import { User } from './types.ts';

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [restoreLoading, setRestoreLoading] = useState(true);

  // Auto session retention on mount
  useEffect(() => {
    const savedUserEmail = localStorage.getItem('vav_crm_user_email');
    if (savedUserEmail) {
      fetch(`/api/auth/user/${savedUserEmail}`)
        .then((res) => {
          if (res.ok) {
            return res.json();
          }
          throw new Error('Session invalid');
        })
        .then((data) => {
          setUser(data.user);
        })
        .catch(() => {
          localStorage.removeItem('vav_crm_user_email');
        })
        .finally(() => {
          setRestoreLoading(false);
        });
    } else {
      setRestoreLoading(false);
    }
  }, []);

  const handleLoginSuccess = (loggedInUser: User) => {
    setUser(loggedInUser);
    localStorage.setItem('vav_crm_user_email', loggedInUser.email);
  };

  const handleLogout = () => {
    setUser(null);
    localStorage.removeItem('vav_crm_user_email');
  };

  if (restoreLoading) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col justify-center items-center">
        <span className="animate-spin h-8 w-8 border-4 border-sky-400 border-t-transparent rounded-full mb-3" />
        <p className="text-xs font-bold text-slate-500 uppercase tracking-widest font-display">Initializing VAV CRM Systems...</p>
      </div>
    );
  }

  // Role-Based Router
  if (!user) {
    return <Login onLoginSuccess={handleLoginSuccess} />;
  }

  switch (user.role) {
    case 'student':
      return <StudentDashboard user={user} onLogout={handleLogout} />;
    case 'teacher':
      return <TeacherDashboard user={user} onLogout={handleLogout} />;
    case 'admin':
      return <AdminDashboard user={user} onLogout={handleLogout} />;
    default:
      return <Login onLoginSuccess={handleLoginSuccess} />;
  }
}
