"use client";

import { useState, useEffect, useMemo } from 'react';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { v4 as uuidv4 } from 'uuid';

// Define the type for the exposed Electron API
declare global {
  interface Window {
    electronAPI: {
      supabaseUrl: string;
      supabaseAnonKey: string;
    };
  }
}

// Initialize Supabase client outside the component, once
let supabase: SupabaseClient;
if (typeof window !== 'undefined' && window.electronAPI) {
    supabase = createClient(window.electronAPI.supabaseUrl, window.electronAPI.supabaseAnonKey);
}

export default function Home() {
  const [formData, setFormData] = useState({
    url: 'https://tickets.interpark.com/goods/25007798',
    seat: '1',
    date: '1',
  });
  // State for the notification email
  const [notificationEmail, setNotificationEmail] = useState('');

  const [logs, setLogs] = useState<string[]>([]);
  const [status, setStatus] = useState('Idle');
  const [browserLaunched, setBrowserLaunched] = useState(false);

  const sessionId = useMemo(() => uuidv4(), []);

  useEffect(() => {
    if (!supabase) {
        addLog("[ERROR] - Supabase client could not be initialized. Is the app running in Electron?", false);
        return;
    }
    addLog('Welcome! Please launch the browser to begin.');

    const channel = supabase
      .channel(`logs:${sessionId}`)
      .on('postgres_changes', { 
        event: 'INSERT', 
        schema: 'public', 
        table: 'logs',
        filter: `session_id=eq.${sessionId}`
      }, (payload) => {
        const newLog = payload.new as { level: string; message: string };
        addLog(`[${newLog.level}] - ${newLog.message}`, false);
      })
      .subscribe();

    return () => {
      if (supabase) supabase.removeChannel(channel);
    };
  }, [sessionId]);

  const addLog = (message: string, withTimestamp = true) => {
    const prefix = withTimestamp ? `[${new Date().toLocaleTimeString()}]` : '';
    setLogs(prev => [...prev, `${prefix} ${message}`.trim()]);
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const handleLaunch = async () => {
    setStatus('Launching...');
    addLog('Requesting to launch a new browser...');
    const { error } = await supabase.from('commands').insert({
      session_id: sessionId,
      command: 'launch-browser'
    });
    if (error) {
      addLog(`[ERROR] - Failed to send launch command: ${error.message}`);
      setStatus('Error');
    } else {
      setStatus('Waiting for user login');
      setBrowserLaunched(true);
    }
  };

  const handleRun = async () => {
    if (!notificationEmail) {
        addLog('[ERROR] - Please enter a notification email address.');
        return;
    }
    setStatus('Running...');
    addLog('Starting automation process...');
    const { error } = await supabase.from('commands').insert({
      session_id: sessionId,
      command: 'start-automation',
      payload: { ...formData, notificationEmail } // Send email along with other data
    });
    if (error) {
      addLog(`[ERROR] - Failed to send start command: ${error.message}`);
      setStatus('Error');
    } else {
      setStatus('Automation started');
    }
  };

  return (
    <main className="flex min-h-screen flex-col items-center justify-center p-8 bg-gray-50">
      <div className="w-full max-w-2xl bg-white rounded-lg shadow-md p-8">
        <h1 className="text-3xl font-bold mb-6 text-center text-gray-800">
          Interpark Auto-Ticketing (Supabase Edition)
        </h1>
        
        <div className="space-y-6">
          {/* Input fields */}
          <div>
            <label htmlFor="notificationEmail" className="block text-sm font-medium text-gray-700">
              알림 받을 이메일 주소
            </label>
            <input
              type="email"
              name="notificationEmail"
              id="notificationEmail"
              value={notificationEmail}
              onChange={(e) => setNotificationEmail(e.target.value)}
              required
              disabled={browserLaunched}
              className="mt-1 block w-full px-3 py-2 bg-white border border-gray-300 rounded-md shadow-sm placeholder-gray-400 focus:outline-none focus:ring-indigo-500 focus:border-indigo-500 disabled:bg-gray-100"
              placeholder="user@example.com"
            />
          </div>
          <div>
            <label htmlFor="url" className="block text-sm font-medium text-gray-700">
              공연 URL 또는 상품 ID
            </label>
            <input
              type="text"
              name="url"
              id="url"
              value={formData.url}
              onChange={handleChange}
              required
              disabled={browserLaunched}
              className="mt-1 block w-full px-3 py-2 bg-white border border-gray-300 rounded-md shadow-sm placeholder-gray-400 focus:outline-none focus:ring-indigo-500 focus:border-indigo-500 disabled:bg-gray-100"
            />
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <label htmlFor="seat" className="block text-sm font-medium text-gray-700">
                좌석 수
              </label>
              <input
                type="number"
                name="seat"
                id="seat"
                value={formData.seat}
                onChange={handleChange}
                required
                min="1"
                disabled={browserLaunched}
                className="mt-1 block w-full px-3 py-2 bg-white border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-indigo-500 focus:border-indigo-500 disabled:bg-gray-100"
              />
            </div>
            <div>
              <label htmlFor="date" className="block text-sm font-medium text-gray-700">
                공연일 (첫날=1, 둘째날=2)
              </label>
              <input
                type="number"
                name="date"
                id="date"
                value={formData.date}
                onChange={handleChange}
                required
                min="1"
                disabled={browserLaunched}
                className="mt-1 block w-full px-3 py-2 bg-white border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-indigo-500 focus:border-indigo-500 disabled:bg-gray-100"
              />
            </div>
          </div>
          {!browserLaunched ? (
            <button onClick={handleLaunch} className="w-full flex justify-center py-3 px-4 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500">
              1. 브라우저 실행 및 로그인 준비
            </button>
          ) : (
            <button onClick={handleRun} className="w-full flex justify-center py-3 px-4 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500">
              2. 자동화 시작 (로그인 및 페이지 이동 완료 후 클릭)
            </button>
          )}
        </div>

        <div className="mt-8">
          <h2 className="text-xl font-semibold text-gray-800 mb-4">
            상태: <span className="font-mono text-indigo-600">{status}</span>
          </h2>
          <div className="w-full h-48 bg-gray-900 text-white font-mono text-sm rounded-md p-4 overflow-y-auto">
            {logs.map((log, index) => (
              <p key={index} className="whitespace-pre-wrap">{log}</p>
            ))}
          </div>
        </div>
      </div>
    </main>
  );
}
