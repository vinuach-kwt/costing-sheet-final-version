/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { Lock, User as UserIcon, Shield, AlertCircle, KeyRound, Monitor } from 'lucide-react';
import { User, UserRole } from '../types';

interface LoginScreenProps {
  onLoginSuccess: (user: User) => void;
}

export default function LoginScreen({ onLoginSuccess }: LoginScreenProps) {
  const [username, setUsername] = useState('admin');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  // Quick fill accounts lists for beautiful onboarding UX
  const defaultAccounts = [
    { user: 'admin', role: 'Admin (Full Access)', pass: 'admin123' },
    { user: 'manager', role: 'Manager (Costing + Reports)', pass: 'manager123' },
    { user: 'viewer', role: 'Viewer (Read Only)', pass: 'viewer123' },
  ];

  const handleQuickFill = (acc: typeof defaultAccounts[0]) => {
    setUsername(acc.user);
    setPassword(acc.pass);
    setError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!password) {
      setError('Please enter your password.');
      return;
    }

    setIsLoading(true);
    setError(null);

    try {
      const response = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      });

      const data = await response.json();
      if (response.ok && data.success) {
        onLoginSuccess({
          username: data.username,
          role: data.role as UserRole,
        });
      } else {
        setError(data.message || 'Invalid password.');
      }
    } catch (err) {
      setError('Connection to offline server failed. Please check backend.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div id="login_screen_container" className="min-h-screen bg-slate-900 flex flex-col justify-center py-12 sm:px-6 lg:px-8 font-sans transition-all">
      <div className="sm:mx-auto sm:w-full sm:max-w-md text-center">
        <div className="mx-auto h-12 w-12 rounded-xl bg-blue-600 flex items-center justify-center shadow-lg shadow-blue-500/20 mb-4 animate-fade-in">
          <Shield className="h-6 w-6 text-white" />
        </div>
        <h2 className="text-3xl font-bold tracking-tight text-white mb-2 font-sans">
          Tender Costing DB
        </h2>
        <p className="text-sm text-slate-400 max-w-sm mx-auto">
          Offline Costing & Quotation Desktop Suite
        </p>
      </div>

      <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md">
        <div className="bg-slate-800 py-8 px-4 shadow-xl border border-slate-700/60 rounded-2xl sm:px-10">
          <form className="space-y-6" onSubmit={handleSubmit} id="login_form">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">
                User Credentials
              </label>
              <div className="relative rounded-lg shadow-sm">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                  <UserIcon className="h-5 w-5 text-slate-500" />
                </div>
                <select
                  value={username}
                  onChange={(e) => {
                    setUsername(e.target.value);
                    setPassword('');
                    setError(null);
                  }}
                  id="username_field"
                  className="block w-full pl-10 pr-3 py-2.5 bg-slate-900 border border-slate-700 rounded-xl text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-sm font-medium cursor-pointer"
                >
                  <option value="admin">Administrator (admin)</option>
                  <option value="manager">Manager (manager)</option>
                  <option value="viewer">Viewer (viewer)</option>
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="password" className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">
                Password
              </label>
              <div className="relative rounded-lg shadow-sm">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                  <Lock className="h-5 w-5 text-slate-500" />
                </div>
                <input
                  id="password"
                  name="password"
                  type="password"
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter role password"
                  className="block w-full pl-10 pr-3 py-2.5 bg-slate-900 border border-slate-700 rounded-xl text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-sm"
                />
              </div>
            </div>

            {error && (
              <div className="bg-red-950/40 border border-red-500/50 rounded-xl p-3 flex items-start gap-2 text-red-200 text-xs text-left animate-shake" id="login_error">
                <AlertCircle className="h-4 w-4 text-red-400 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <div>
              <button
                type="submit"
                disabled={isLoading}
                id="login_button"
                className="w-full flex justify-center py-3 px-4 border border-transparent rounded-xl text-sm font-semibold text-white bg-blue-600 hover:bg-blue-500 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 shadow-md shadow-blue-600/10 active:scale-[0.98] transition-all disabled:opacity-50 cursor-pointer"
              >
                {isLoading ? 'Authenticating...' : 'Access Tender System'}
              </button>
            </div>
          </form>

          {/* Setup default accounts uploader guides for developer/user speed */}
          <div className="mt-8 border-t border-slate-700/60 pt-6">
            <span className="block text-center text-xs font-semibold tracking-wider text-slate-500 uppercase mb-4">
              Quick Accounts Access
            </span>
            <div className="grid grid-cols-1 gap-2">
              {defaultAccounts.map((acc) => (
                <button
                  key={acc.user}
                  type="button"
                  id={`quick_fill_${acc.user}`}
                  onClick={() => handleQuickFill(acc)}
                  className="flex items-center justify-between px-3 py-2 bg-slate-900/50 border border-slate-700/50 rounded-xl hover:bg-slate-700/40 text-left text-xs text-slate-300 transition-colors cursor-pointer"
                >
                  <span className="flex items-center gap-1.5 font-medium">
                    <KeyRound className="h-3.5 w-3.5 text-blue-400" />
                    {acc.role}
                  </span>
                  <span className="font-mono text-[10px] text-slate-500 bg-slate-950 px-1.5 py-0.5 rounded">
                    {acc.pass}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Footer indication */}
      <div className="mt-8 text-center text-xs text-slate-500 flex items-center justify-center gap-1.5 font-mono">
        <Monitor className="h-3 w-3" />
        <span>Local Database Isolated Sandbox App</span>
      </div>
    </div>
  );
}
