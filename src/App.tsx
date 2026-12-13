/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import {
  Camera,
  ShieldAlert,
  UserCheck,
  Download,
  Trash2,
  Sun,
  Moon,
  Sparkles,
  CheckCircle2,
  Lock,
  EyeOff,
  KeyRound,
  ArrowRight,
  LogOut
} from 'lucide-react';
import type { User } from '@supabase/supabase-js';
import { supabase, visitorPhotosBucket } from './lib/supabase';

interface CapturedPhoto {
  id: string;
  storagePath: string;
  signedUrl: string;
  capturedAt: string;
}

export default function App() {
  const [darkMode, setDarkMode] = useState<boolean>(true);

  // Read role from Hash (#admin / #user) or Query (?role=admin / ?role=user)
  const getInitialRole = (): 'user' | 'admin' => {
    const hash = window.location.hash.replace('#', '');
    if (hash === 'admin' || hash === 'user') return hash;
    const queryParams = new URLSearchParams(window.location.search);
    if (queryParams.get('role') === 'admin') return 'admin';
    return 'user';
  };

  const [role, setRole] = useState<'user' | 'admin'>(getInitialRole);
  const [adminUser, setAdminUser] = useState<User | null>(null);
  const [isAdmin, setIsAdmin] = useState<boolean>(false);
  const [adminEmailInput, setAdminEmailInput] = useState<string>('');
  const [adminPasswordInput, setAdminPasswordInput] = useState<string>('');
  const [adminError, setAdminError] = useState<string | null>(null);
  const [isAdminSubmitting, setIsAdminSubmitting] = useState<boolean>(false);
  const [capturedPhotos, setCapturedPhotos] = useState<CapturedPhoto[]>([]);
  const [isLoadingPhotos, setIsLoadingPhotos] = useState<boolean>(false);
  const [galleryError, setGalleryError] = useState<string | null>(null);
  const [consentOpen, setConsentOpen] = useState<boolean>(false);
  const [isCapturing, setIsCapturing] = useState<boolean>(false);
  const [captureError, setCaptureError] = useState<string | null>(null);
  const [captureNotice, setCaptureNotice] = useState<string | null>(null);
  const [photoRevealed, setPhotoRevealed] = useState<boolean>(false);
  const [isProtectedBlocked, setIsProtectedBlocked] = useState<boolean>(false);

  const demoPhotos = Array.from({ length: 18 }, (_, index) => index + 1);

  useEffect(() => {
    if (darkMode) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [darkMode]);

  useEffect(() => {
    if (!supabase) return;

    let active = true;
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setAdminUser(session?.user ?? null);
    });

    void (async () => {
      try {
        const { data, error } = await supabase.auth.getSession();
        if (!active) return;
        if (error) {
          setAdminError(error.message);
          return;
        }
        setAdminUser(data.session?.user ?? null);
      } catch (error) {
        if (active) {
          setAdminError(error instanceof Error ? error.message : 'Could not restore the admin session.');
        }
      }
    })();

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    const client = supabase;
    if (!adminUser || !client) {
      setIsAdmin(false);
      return;
    }

    let active = true;
    void (async () => {
      try {
        const { data, error } = await client.rpc('is_app_admin');
        if (!active) return;
        if (error) {
          setAdminError(error.message);
          setIsAdmin(false);
          return;
        }
        setIsAdmin(data === true);
        if (data !== true) {
          setAdminError('This account is not authorized as an admin.');
        } else {
          setAdminError(null);
        }
      } catch (error) {
        if (active) {
          setAdminError(error instanceof Error ? error.message : 'Could not verify admin access.');
          setIsAdmin(false);
        }
      }
    })();

    return () => {
      active = false;
    };
  }, [adminUser]);

  const refreshCapturedPhotos = async () => {
    const client = supabase;
    if (!client) {
      throw new Error('Supabase is not configured. Set the VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY environment variables.');
    }

    const { data, error } = await client.storage
      .from(visitorPhotosBucket)
      .list('', { limit: 1000, sortBy: { column: 'created_at', order: 'desc' } });
    if (error) throw error;

    const photos = await Promise.all(
      data
        .filter(file => file.name.toLowerCase().endsWith('.jpg'))
        .map(async file => {
          const { data: signedUrlData, error: signedUrlError } = await client.storage
            .from(visitorPhotosBucket)
            .createSignedUrl(file.name, 60 * 60);
          if (signedUrlError) throw signedUrlError;
          return {
            id: file.id ?? file.name,
            storagePath: file.name,
            signedUrl: signedUrlData.signedUrl,
            capturedAt: file.created_at ?? ''
          };
        })
    );

    setCapturedPhotos(photos);
  };

  useEffect(() => {
    if (role !== 'admin' || !isAdmin) {
      setCapturedPhotos([]);
      return;
    }

    let active = true;
    setIsLoadingPhotos(true);
    setGalleryError(null);
    refreshCapturedPhotos()
      .catch(error => {
        if (active) {
          setGalleryError(error instanceof Error ? error.message : 'Could not load stored photos.');
        }
      })
      .finally(() => {
        if (active) setIsLoadingPhotos(false);
      });

    return () => {
      active = false;
    };
  }, [role, isAdmin]);

  // Listen to hash changes
  useEffect(() => {
    const handleHashChange = () => {
      const hash = window.location.hash.replace('#', '');
      if (hash === 'admin' || hash === 'user') {
        setRole(hash);
      }
    };
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  const switchRole = (newRole: 'user' | 'admin') => {
    setRole(newRole);
    window.location.hash = newRole;
  };

  // Detect window blur / screenshot switch attempt
  useEffect(() => {
    const handleBlur = () => {
      if (photoRevealed) {
        setIsProtectedBlocked(true);
      }
    };
    const handleFocus = () => {
      setIsProtectedBlocked(false);
    };

    window.addEventListener('blur', handleBlur);
    window.addEventListener('focus', handleFocus);
    return () => {
      window.removeEventListener('blur', handleBlur);
      window.removeEventListener('focus', handleFocus);
    };
  }, [photoRevealed]);

  const handleUserClick = () => {
    setCaptureError(null);
    setCaptureNotice(null);
    setConsentOpen(true);
  };

  const handleConsentAndCapture = async () => {
    const client = supabase;
    if (!client) {
      setCaptureError('Supabase is not configured. Add the project URL and publishable key, then restart the app.');
      return;
    }

    let stream: MediaStream | null = null;
    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.style.position = 'fixed';
    video.style.left = '-9999px';
    video.style.top = '-9999px';
    document.body.appendChild(video);
    setCaptureError(null);
    setIsCapturing(true);

    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error('Camera access requires a secure HTTPS page and a supported browser.');
      }

      stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false
      });

      video.srcObject = stream;
      await video.play();

      await new Promise<void>((resolve, reject) => {
        const timeout = window.setTimeout(() => reject(new Error('The camera did not become ready in time.')), 10000);
        const checkReady = () => {
          if (video.videoWidth > 0 && video.videoHeight > 0) {
            window.clearTimeout(timeout);
            resolve();
          }
        };
        video.addEventListener('loadedmetadata', checkReady, { once: true });
        checkReady();
      });

      const canvas = document.createElement('canvas');
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        throw new Error('Could not prepare the camera image.');
      }

      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const photoBlob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob(blob => {
          if (blob) resolve(blob);
          else reject(new Error('Could not encode the camera image.'));
        }, 'image/jpeg', 0.85);
      });

      const storagePath = `${crypto.randomUUID()}.jpg`;
      const { error } = await client.storage
        .from(visitorPhotosBucket)
        .upload(storagePath, photoBlob, {
          cacheControl: '3600',
          contentType: 'image/jpeg',
          upsert: false
        });
      if (error) throw error;

      setPhotoRevealed(true);
      setConsentOpen(false);
      setCaptureNotice('Your photo was uploaded to private storage.');
    } catch (error) {
      setCaptureError(error instanceof Error ? error.message : 'Camera capture or upload failed.');
    } finally {
      stream?.getTracks().forEach(track => track.stop());
      video.pause();
      video.srcObject = null;
      video.remove();
      setIsCapturing(false);
    }
  };

  const handleDeclineCamera = () => {
    setConsentOpen(false);
    setPhotoRevealed(true);
    setCaptureNotice(null);
  };

  const handleAdminLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    const client = supabase;
    if (!client) {
      setAdminError('Supabase is not configured. Set the VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY environment variables.');
      return;
    }

    setAdminError(null);
    setIsAdminSubmitting(true);
    try {
      const { data, error } = await client.auth.signInWithPassword({
        email: adminEmailInput.trim(),
        password: adminPasswordInput
      });
      if (error) throw error;

      const { data: authorized, error: authorizationError } = await client.rpc('is_app_admin');
      if (authorizationError) throw authorizationError;
      if (authorized !== true) {
        await client.auth.signOut();
        throw new Error('This account is not authorized as an admin.');
      }

      setAdminUser(data.user);
      setIsAdmin(true);
    } catch (error) {
      setAdminError(error instanceof Error ? error.message : 'Admin sign-in failed.');
    } finally {
      setIsAdminSubmitting(false);
    }
  };

  const handleAdminLogout = async () => {
    if (!supabase) return;
    const { error } = await supabase.auth.signOut();
    if (error) setAdminError(error.message);
    else {
      setAdminUser(null);
      setIsAdmin(false);
      setAdminError(null);
    }
  };

  const handleDeletePhoto = async (photo: CapturedPhoto) => {
    if (!supabase) return;
    setGalleryError(null);
    const { error } = await supabase.storage
      .from(visitorPhotosBucket)
      .remove([photo.storagePath]);
    if (error) {
      setGalleryError(error.message);
      return;
    }
    setCapturedPhotos(current => current.filter(item => item.id !== photo.id));
  };

  const handleClearPhotos = async () => {
    if (!supabase || capturedPhotos.length === 0) return;
    setGalleryError(null);
    const { error } = await supabase.storage
      .from(visitorPhotosBucket)
      .remove(capturedPhotos.map(photo => photo.storagePath));
    if (error) {
      setGalleryError(error.message);
      return;
    }
    setCapturedPhotos([]);
  };

  const t = {
    appName: 'Camera Photo Gallery',
    clickToView: 'Continue to gallery',
    photoTitle: 'Photo Gallery',
    adminTitle: 'Admin Dashboard (Consented Photos)',
    adminDesc: 'Photos visitors explicitly agreed to capture and upload:',
    totalCaptured: 'Total Photos:',
    clearAll: 'Clear All',
    download: 'Download',
    delete: 'Delete',
    protectedMsg: 'Hiding photos when switching tabs cannot fully prevent screenshots.',
    consentTitle: 'Camera and photo upload consent',
    consentDescription: 'If you agree, this site will request camera access, take one photo, and upload it to private Supabase Storage. The site administrator can view, download, or delete the uploaded photo. If you decline, no camera photo will be taken or uploaded, and you can still view the gallery.',
    consentAgree: 'Agree, take and upload one photo',
    consentDecline: 'Decline and view gallery only',
    capturing: 'Capturing and uploading...',
    galleryHint: 'These gallery images are static. Camera use and photo upload require your separate consent.',
    supabaseMissing: 'Supabase is not configured. Check VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY.',
    passwordPromptTitle: 'Sign in to the Admin Dashboard',
    emailPlaceholder: 'Admin email',
    passwordPlaceholder: 'Password',
    loginBtn: 'Sign in as Admin',
    adminLogout: 'Sign out',
    loadingPhotos: 'Loading photos...',
    noCapturedPhotos: 'There are no consented uploads yet.'
  };

  return (
    <div
      className="min-h-screen bg-slate-955 text-slate-100 flex flex-col font-sans selection:bg-indigo-500 selection:text-white select-none"
      onContextMenu={(e) => e.preventDefault()}
    >
      {/* Top Header */}
      <header className="flex items-center justify-between gap-4 px-6 py-4 bg-slate-900/80 backdrop-blur-md border-b border-slate-800 sticky top-0 z-50">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-indigo-600 to-violet-500 flex items-center justify-center shadow-lg shadow-indigo-500/30">
            <Camera className="w-5 h-5 text-white" />
          </div>
          <div>
            <h1 className="text-base font-bold tracking-tight text-white">{t.appName}</h1>
            <p className="text-xs text-indigo-400 font-medium">
              {role === 'user' ? 'Route: #user' : 'Route: #admin'}
            </p>
          </div>
        </div>

        {/* Role Switcher & Controls */}
        <div className="flex items-center gap-3">
          <div className="flex items-center bg-slate-900 border border-slate-700 rounded-xl p-1">
            <button
              onClick={() => switchRole('user')}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors flex items-center gap-1.5 ${
                role === 'user' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              <UserCheck className="w-3.5 h-3.5" />
              <span>User (#user)</span>
            </button>
            <button
              onClick={() => switchRole('admin')}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors flex items-center gap-1.5 ${
                role === 'admin' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              <ShieldAlert className="w-3.5 h-3.5" />
              <span>Admin (#admin)</span>
            </button>
          </div>

          <button
            onClick={() => setDarkMode(!darkMode)}
            className="p-2 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-lg text-slate-300 transition-colors"
          >
            {darkMode ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-indigo-400" />}
          </button>
        </div>
      </header>

      {consentOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/85 p-4">
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="camera-consent-title"
            className="w-full max-w-lg rounded-2xl border border-slate-700 bg-slate-900 p-6 shadow-2xl"
          >
            <h2 id="camera-consent-title" className="mb-3 text-lg font-bold text-white">
              {t.consentTitle}
            </h2>
            <p className="mb-5 text-sm leading-6 text-slate-300">{t.consentDescription}</p>
            {captureError && (
              <p role="alert" className="mb-4 rounded-lg border border-red-500/30 bg-red-950/40 p-3 text-sm text-red-300">
                {captureError}
              </p>
            )}
            <div className="flex flex-col gap-3 sm:flex-row">
              <button
                type="button"
                onClick={handleConsentAndCapture}
                disabled={isCapturing}
                className="flex-1 rounded-xl bg-indigo-600 px-4 py-3 text-sm font-bold text-white transition-colors hover:bg-indigo-500 disabled:cursor-wait disabled:opacity-60"
              >
                {isCapturing ? t.capturing : t.consentAgree}
              </button>
              <button
                type="button"
                onClick={handleDeclineCamera}
                disabled={isCapturing}
                className="flex-1 rounded-xl border border-slate-600 px-4 py-3 text-sm font-medium text-slate-200 transition-colors hover:bg-slate-800 disabled:opacity-60"
              >
                {t.consentDecline}
              </button>
            </div>
          </section>
        </div>
      )}

      {/* Main Body */}
      <main className="flex-1 max-w-6xl w-full mx-auto p-4 md:p-6 flex flex-col gap-6">
        {role === 'user' ? (
          /* USER MODE */
          <div className="flex flex-col items-center justify-center min-h-[500px] gap-6 text-center">
            {!photoRevealed ? (
              <div className="bg-slate-900 border border-slate-800 rounded-3xl p-8 shadow-2xl max-w-md w-full flex flex-col items-center gap-6">
                <div className="w-20 h-20 rounded-2xl bg-indigo-600/20 border border-indigo-500/30 flex items-center justify-center text-indigo-400 shadow-xl">
                  <Sparkles className="w-10 h-10 animate-pulse" />
                </div>
                <div>
                  <h2 className="text-xl font-bold text-white mb-2">{t.photoTitle}</h2>
                  <p className="text-xs text-slate-400">
                    {t.galleryHint}
                  </p>
                </div>
                <button
                  onClick={handleUserClick}
                  className="w-full py-3.5 bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 text-white font-bold text-sm rounded-xl shadow-lg shadow-indigo-600/30 transition-all duration-200"
                >
                  {t.clickToView}
                </button>
              </div>
            ) : (
              <div className="relative bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-2xl max-w-4xl w-full flex flex-col gap-4">
                {captureNotice && (
                  <p role="status" className="rounded-lg border border-emerald-500/30 bg-emerald-950/30 p-3 text-sm text-emerald-300">
                    {captureNotice}
                  </p>
                )}
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-white flex items-center gap-1.5">
                    <Lock className="w-4 h-4 text-emerald-400" />
                    {t.photoTitle} ({demoPhotos.length} Demo Images)
                  </h3>
                  <button
                    onClick={() => setPhotoRevealed(false)}
                    className="text-xs text-indigo-400 hover:underline"
                  >
                    Back
                  </button>
                </div>

                {/* Grid of all user photos with Anti-Screenshot Shield */}
                <div className="relative grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4 max-h-[600px] overflow-y-auto p-2 bg-slate-950 rounded-2xl border border-slate-800">
                  {demoPhotos.map((photoNumber) => (
                    <div key={photoNumber} className="relative aspect-[3/4] rounded-xl overflow-hidden border border-slate-800 bg-slate-900 group">
                      <div
                        role="img"
                        aria-label={`Demo placeholder ${photoNumber}`}
                        className={`w-full h-full flex flex-col items-center justify-center gap-3 bg-gradient-to-br from-indigo-950 via-slate-900 to-violet-950 text-indigo-300 transition-all duration-300 ${
                          isProtectedBlocked ? 'blur-xl' : ''
                        }`}
                      >
                        <Sparkles className="w-10 h-10" aria-hidden="true" />
                        <span className="text-xs font-medium">Demo placeholder</span>
                      </div>
                      <div className="absolute bottom-2 left-2 px-2 py-1 bg-slate-950/80 rounded text-[10px] text-slate-300">
                        Demo #{photoNumber}
                      </div>
                    </div>
                  ))}

                  {/* Anti-Recording / Blur Shield Overlay */}
                  {isProtectedBlocked && (
                    <div className="absolute inset-0 bg-slate-950/95 flex flex-col items-center justify-center p-6 text-center z-30">
                      <EyeOff className="w-12 h-12 text-amber-400 mb-3 animate-pulse" />
                      <p className="text-xs font-semibold text-amber-300">{t.protectedMsg}</p>
                    </div>
                  )}
                </div>

                <p className="text-xs text-slate-400 flex items-center justify-center gap-1">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400" /> {t.galleryHint}
                </p>
              </div>
            )}
          </div>
        ) : (
          /* ADMIN MODE */
          <div>
            {!isAdmin ? (
              <div className="flex flex-col items-center justify-center min-h-[450px]">
                <form
                  onSubmit={handleAdminLogin}
                  className="bg-slate-900 border border-slate-800 rounded-3xl p-8 shadow-2xl max-w-md w-full flex flex-col items-center gap-5"
                >
                  <div className="w-16 h-16 rounded-2xl bg-indigo-600/20 border border-indigo-500/30 flex items-center justify-center text-indigo-400 shadow-xl">
                    <KeyRound className="w-8 h-8" />
                  </div>
                  <div className="text-center">
                    <h2 className="text-lg font-bold text-white mb-1">{t.passwordPromptTitle}</h2>
                    <p className="text-xs text-slate-400">Route: <code className="text-indigo-400">#admin</code></p>
                  </div>

                  <input
                    type="email"
                    value={adminEmailInput}
                    onChange={(e) => setAdminEmailInput(e.target.value)}
                    placeholder={t.emailPlaceholder}
                    autoComplete="email"
                    required
                    className="w-full px-4 py-3 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500"
                  />
                  <input
                    type="password"
                    value={adminPasswordInput}
                    onChange={(e) => setAdminPasswordInput(e.target.value)}
                    placeholder={t.passwordPlaceholder}
                    autoComplete="current-password"
                    required
                    className="w-full px-4 py-3 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500"
                  />

                  {adminError && (
                    <p role="alert" className="text-xs text-red-400 font-medium">{adminError}</p>
                  )}
                  {!supabase && (
                    <p role="alert" className="text-xs text-amber-300">{t.supabaseMissing}</p>
                  )}

                  <button
                    type="submit"
                    disabled={isAdminSubmitting || !supabase}
                    className="w-full py-3 bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-sm rounded-xl shadow-lg shadow-indigo-600/30 transition-colors flex items-center justify-center gap-2 disabled:cursor-wait disabled:opacity-60"
                  >
                    <span>{isAdminSubmitting ? t.loadingPhotos : t.loginBtn}</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </form>
              </div>
            ) : (
              <div className="flex flex-col gap-6">
                <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-xl flex items-center justify-between">
                  <div>
                    <h2 className="text-base font-bold text-white flex items-center gap-2">
                      <ShieldAlert className="w-5 h-5 text-indigo-400" />
                      {t.adminTitle}
                    </h2>
                    <p className="text-xs text-slate-400 mt-1">{t.adminDesc}</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="text-xs font-semibold px-3 py-1 bg-indigo-950 text-indigo-300 border border-indigo-800 rounded-lg">
                      {t.totalCaptured} {capturedPhotos.length}
                    </span>
                    {capturedPhotos.length > 0 && (
                      <button
                        type="button"
                        onClick={handleClearPhotos}
                        className="px-3 py-1.5 bg-red-600/20 hover:bg-red-600/30 text-red-300 border border-red-500/30 rounded-lg text-xs font-medium transition-colors flex items-center gap-1.5"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        {t.clearAll}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={handleAdminLogout}
                      className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg text-xs font-medium transition-colors flex items-center gap-1.5"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      {t.adminLogout}
                    </button>
                  </div>
                </div>

                {galleryError && (
                  <p role="alert" className="rounded-lg border border-red-500/30 bg-red-950/40 p-3 text-sm text-red-300">
                    {galleryError}
                  </p>
                )}

                {isLoadingPhotos ? (
                  <div className="bg-slate-900 border border-slate-800 rounded-2xl p-12 text-center text-slate-400 text-xs">
                    {t.loadingPhotos}
                  </div>
                ) : capturedPhotos.length === 0 ? (
                  <div className="bg-slate-900 border border-slate-800 rounded-2xl p-12 text-center text-slate-400 text-xs">
                    {t.noCapturedPhotos}
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                    {capturedPhotos.map((photo, idx) => (
                      <div key={photo.id} className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden flex flex-col shadow-xl">
                        <div className="relative aspect-video bg-slate-950">
                          <img src={photo.signedUrl} alt={`Visitor ${idx + 1}`} className="w-full h-full object-cover" />
                        </div>
                        <div className="p-4 flex flex-col gap-2 bg-slate-900">
                          <div className="flex items-center justify-between text-xs text-slate-400">
                            <span>#{capturedPhotos.length - idx}</span>
                            <span>{photo.capturedAt ? new Date(photo.capturedAt).toLocaleString() : ''}</span>
                          </div>
                          <div className="flex items-center justify-between pt-2 border-t border-slate-800">
                            <a
                              href={photo.signedUrl}
                              download={`visitor_${photo.id}.jpg`}
                              className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg text-xs font-medium transition-colors flex items-center gap-1.5"
                            >
                              <Download className="w-3.5 h-3.5" />
                              {t.download}
                            </a>
                            <button
                              type="button"
                              onClick={() => handleDeletePhoto(photo)}
                              className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-red-400 rounded-lg text-xs font-medium transition-colors flex items-center gap-1.5"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              {t.delete}
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </main>

      {/* Footer */}
      <footer className="py-4 px-6 bg-slate-900 border-t border-slate-800 text-center text-xs text-slate-500">
        © 2026 Camera Photo Gallery. Educational Sandbox Demonstration.
      </footer>
    </div>
  );
}
