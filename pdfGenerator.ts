/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { motion } from 'motion/react';
import { ShieldCheck, AlertCircle, Loader2, Lock, GraduationCap, School, BookOpen } from 'lucide-react';
import { User } from '../types.ts';
import { googleSignIn } from '../lib/workspace.ts';

// @ts-ignore
import studentActivityImg from '../assets/images/student_activity_1780558408093.png';

interface LoginProps {
  onLoginSuccess: (user: User) => void;
}

export function VavSchoolLogo({ className = "h-8 w-8" }: { className?: string }) {
  const maskId = "vav-school-logo-mask";
  
  return (
    <svg 
      viewBox="0 0 100 92" 
      className={className} 
      fill="currentColor"
      xmlns="http://www.w3.org/2000/svg"
    >
      <defs>
        <mask id={maskId}>
          {/* All parts of the canvas keep full opacity (white in mask matches 100% visible) */}
          <rect x="-10" y="-10" width="120" height="110" fill="white" />
          {/* Black circle cutouts will produce perfectly transparent holes in our logo */}
          <circle cx="50" cy="18" r="3.2" fill="black" />
          <circle cx="38" cy="39" r="3.2" fill="black" />
          <circle cx="62" cy="39" r="3.2" fill="black" />
          <circle cx="26" cy="60" r="3.2" fill="black" />
          <circle cx="50" cy="60" r="3.2" fill="black" />
          <circle cx="74" cy="60" r="3.2" fill="black" />
        </mask>
      </defs>

      {/* Triangles drawn with round joint corners, masked so the circles are completely transparent */}
      <g 
        stroke="currentColor" 
        strokeWidth="2.5" 
        strokeLinejoin="round" 
        fill="currentColor"
        mask={`url(#${maskId})`}
      >
        {/* Row 1 */}
        <polygon points="50,4 38,25 62,25" />
        {/* Row 2 */}
        <polygon points="38,25 26,46 50,46" />
        <polygon points="62,25 50,46 74,46" />
        {/* Row 3 */}
        <polygon points="26,46 14,67 38,67" />
        <polygon points="50,46 38,67 62,67" />
        <polygon points="74,46 62,67 86,67" />
        {/* Row 4 (Bottom edge) */}
        <polygon points="14,67 2,88 26,88" />
        <polygon points="38,67 26,88 50,88" />
        <polygon points="62,67 50,88 74,88" />
        <polygon points="86,67 74,88 98,88" />
      </g>
    </svg>
  );
}

export function Login({ onLoginSuccess }: LoginProps) {
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [errorType, setErrorType] = useState<'DOMAIN_RESTRICTED' | 'NOT_REGISTERED' | 'AUTH_ERROR' | null>(null);

  const handleGoogleSignInClick = async () => {
    setIsLoading(true);
    setErrorMsg(null);
    setErrorType(null);

    try {
      // 1. Trigger Google Popup Authentication
      const result = await googleSignIn();
      if (!result) {
        throw new Error('Google Sign-In was cancelled.');
      }

      const { user: firebaseUser } = result;
      const email = firebaseUser.email || '';
      const name = firebaseUser.displayName || '';
      const avatarUrl = firebaseUser.photoURL || '';

      // 2. Client-side Domain Restriction Guard
      if (!email.toLowerCase().endsWith('@vavschool.in')) {
        setErrorMsg('Access Denied. Only authorized VAV International School accounts can access this portal.');
        setErrorType('DOMAIN_RESTRICTED');
        setIsLoading(false);
        return;
      }

      // 3. Contact Backend for DB Sync and Role-Based Redirection
      const response = await fetch('/api/auth/google-login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, name, avatarUrl })
      });

      const data = await response.json();

      if (!response.ok) {
        setErrorMsg(data.error || 'Authentication denied.');
        setErrorType(data.errorType || 'AUTH_ERROR');
        setIsLoading(false);
        return;
      }

      // 4. Complete Login & Flow Dynamic Redirection
      onLoginSuccess(data.user);
    } catch (err: any) {
      const isPopupClosed = 
        err?.code === 'auth/popup-closed-by-user' || 
        String(err?.message || '').toLowerCase().includes('popup-closed-by-user') || 
        String(err?.message || '').toLowerCase().includes('popup closed');

      const isPopupBlocked = 
        err?.code === 'auth/popup-blocked' || 
        String(err?.message || '').toLowerCase().includes('popup-blocked') || 
        String(err?.message || '').toLowerCase().includes('popup blocked');

      if (isPopupClosed) {
        console.warn('Login process standard cancellation (popup closed by user):', err);
        setErrorMsg('The Google Sign-In helper screen was closed ahead of schedule. Please click "Continue with Google" once more to choose your academic email.');
        setErrorType('AUTH_ERROR');
      } else if (isPopupBlocked) {
        console.warn('Login process exception (popup blocked by browser):', err);
        setErrorMsg('Your browser blockaded the Google security popup. Please permit popups for this school environment or launch the platform in a new dedicated tab.');
        setErrorType('AUTH_ERROR');
      } else {
        console.error('Login process failure:', err);
        setErrorMsg(err.message || 'An error occurred during Google authentication. Please try again.');
        setErrorType('AUTH_ERROR');
      }
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="h-screen w-screen flex bg-slate-50 overflow-hidden font-sans select-none relative" id="login-container">
      {/* LEFT PANEL: Vibrant Artistic Sky-Blue to Indigo Gradient with Waves */}
      <div 
        className="hidden md:flex md:w-1/2 lg:w-3/5 bg-gradient-to-tr from-sky-500 via-sky-400 to-indigo-600 flex-col justify-between p-12 lg:p-16 text-white relative overflow-hidden"
        id="login-graphic-panel"
      >
        <div className="absolute -top-12 -left-12 w-96 h-96 bg-white/10 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute top-1/2 -right-20 w-80 h-80 bg-sky-200/20 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute -bottom-16 left-1/4 w-72 h-72 bg-indigo-200/25 rounded-full blur-3xl pointer-events-none" />

        {/* School Branding Header */}
        <div className="flex items-center gap-4 relative z-10 shrink-0">
          <div className="bg-white/20 backdrop-blur-md p-1.5 h-14 w-14 rounded-2xl shadow-xl flex items-center justify-center border border-white/30 ring-4 ring-white/10 text-white transition hover:scale-105 duration-300">
            <VavSchoolLogo className="h-11 w-11 text-white" />
          </div>
          <div className="flex flex-col">
            <span className="text-xl font-bold tracking-tight text-white leading-none">
              VAV International School
            </span>
            <span className="text-[11px] font-semibold text-sky-100 tracking-wider uppercase mt-1">
              School Portal
            </span>
          </div>
        </div>

        {/* Central Kid Illustration restored back to the card format with glassy backing */}
        <div className="relative z-10 my-auto flex flex-col items-center justify-center text-center space-y-8 w-full">
          <div className="bg-white/80 backdrop-blur-lg p-4.5 rounded-3xl shadow-2xl max-w-[420px] w-full transition duration-500 hover:scale-[1.02] border border-white/25">
            <img 
              src={studentActivityImg} 
              alt="Happy students learning and milestones" 
              referrerPolicy="no-referrer"
              className="w-full h-auto object-contain rounded-2xl"
            />
          </div>
          <div className="space-y-3 max-w-md">
            <h1 className="text-2xl lg:text-3xl font-extrabold text-white leading-tight tracking-tight drop-shadow-sm">
              Inspiring Growth & Learning
            </h1>
            <p className="text-sm font-medium text-sky-100 leading-relaxed max-w-sm mx-auto">
              Welcome to the Digital Portfolio
            </p>
          </div>
        </div>

        {/* Footer info at the base */}
        <div className="relative z-10 text-[10px] text-sky-100 font-bold font-mono tracking-widest opacity-80">
          VAV INTERNATIONAL SCHOOL • ACADEMIC CRM PORTAL © 2026
        </div>
      </div>

      {/* RIGHT PANEL: Sleek Form with Google Continue */}
      <div 
        className="w-full md:w-1/2 lg:w-2/5 flex flex-col justify-center bg-slate-50 p-6 sm:p-10 lg:p-12 overflow-y-auto relative items-center text-center"
        id="login-form-panel"
      >
        {/* Unified elegant card container enclosing all form elements */}
        <div 
          className="my-auto w-full max-w-md bg-white/95 backdrop-blur-md border border-slate-200/60 p-6 sm:p-10 rounded-[28px] shadow-[0_16px_36px_rgba(0,0,0,0.03)] flex flex-col items-center justify-center space-y-8"
          id="unified-login-card"
        >
          {/* Header Description */}
          <div className="space-y-3.5 flex flex-col items-center text-center">
            <div className="inline-flex items-center gap-2 px-3 py-1 bg-sky-50 text-sky-600 rounded-full text-[11px] font-bold uppercase tracking-wider">
              <ShieldCheck className="h-4.5 w-4.5" />
              Secure Hub Identity
            </div>
            <h2 className="text-2xl font-extrabold text-slate-800 tracking-tight leading-snug">
              Academic Portal Access
            </h2>
            <p className="text-xs text-slate-500 font-medium max-w-xs leading-relaxed">
              Authenticating via single-sign-on. Please use your official school registered credentials.
            </p>
          </div>

          {/* Core Content Box with single Google Continue button */}
          <div className="space-y-6 w-full">
            <div className="bg-slate-50/60 backdrop-blur-md border border-slate-100/80 rounded-3xl p-6 space-y-6 shadow-sm flex flex-col items-center" id="glass-auth-container">
              <div className="flex items-center justify-center gap-3 bg-white/70 backdrop-blur-sm p-3 rounded-2xl border border-slate-100/60 w-full" id="glass-sub-status">
                <div className="p-2 bg-sky-50 text-sky-500 rounded-xl shrink-0">
                  <Lock className="h-4.5 w-4.5" />
                </div>
                <div className="text-left">
                  <h4 className="text-xs font-bold text-slate-700">Enforced Verification</h4>
                  <p className="text-[10px] text-slate-500 font-medium">Google Domain Authentication Gate active.</p>
                </div>
              </div>

              {/* Secure Google Button */}
              <button
                type="button"
                onClick={handleGoogleSignInClick}
                disabled={isLoading}
                className="w-full h-12 flex items-center justify-center bg-sky-500 hover:bg-sky-600 text-white font-bold rounded-2xl transition-all duration-300 shadow-[0_4px_16px_rgba(14,165,233,0.3)] hover:shadow-[0_6px_20px_rgba(14,165,233,0.4)] disabled:opacity-50 select-none cursor-pointer text-sm"
              >
                {isLoading ? (
                  <div className="flex items-center justify-center gap-2">
                    <Loader2 className="h-5 w-5 animate-spin" />
                    <span>Connecting Secure Node...</span>
                  </div>
                ) : (
                  <div className="flex items-center justify-center">
                    {/* Official Google G Logo */}
                    <svg className="w-5 h-5 mr-3 bg-white p-1 rounded-lg shadow-sm" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                      <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/>
                      <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
                      <path d="M5.84 14.1c-.22-.66-.35-1.36-.35-2.1s.13-1.44.35-2.1V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l3.66-2.84z" fill="#FBBC05"/>
                      <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
                    </svg>
                    Continue with Google
                  </div>
                )}
              </button>
            </div>

            {/* ERROR PRESENTATION BLOCKS */}
            {errorMsg && (
              <motion.div 
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className={`p-4.5 rounded-2xl border flex items-start gap-3 text-xs leading-relaxed text-left ${
                  errorType === 'DOMAIN_RESTRICTED' 
                    ? 'bg-rose-50 border-rose-100 text-rose-800 shadow-sm shadow-rose-100' 
                    : 'bg-amber-50 border-amber-100 text-amber-850 shadow-sm shadow-amber-100'
                }`}
                id="login-error-card"
              >
                <div className={`p-1.5 rounded-xl shrink-0 ${
                  errorType === 'DOMAIN_RESTRICTED' ? 'bg-rose-100 text-rose-600' : 'bg-amber-100 text-amber-600'
                }`}>
                  <AlertCircle className="h-4 w-4" />
                </div>
                <div className="space-y-1">
                  <h4 className="font-extrabold uppercase text-[10px] tracking-wider">
                    {errorType === 'DOMAIN_RESTRICTED' ? 'Access Blocked' : 'Verification Issue'}
                  </h4>
                  <p className="font-medium text-[11px] leading-snug">
                    {errorMsg}
                  </p>
                  <p className="text-[10px] opacity-80 mt-1">
                    {errorType === 'DOMAIN_RESTRICTED' 
                      ? 'Contact portal administrator if this restriction is unexpected.' 
                      : 'Students and teachers can request registration triggers directly from the administrator.'}
                  </p>
                </div>
              </motion.div>
            )}
          </div>
        </div>

        {/* Small branding copyright in right panel for smaller viewports */}
        <div className="text-[10px] text-slate-400 font-semibold font-mono tracking-wide text-center mt-6 md:hidden">
          VAV International School • CRM © 2026
        </div>
      </div>
    </div>
  );
}
