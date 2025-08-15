// This is the new, standalone Node.js backend server.
const { spawn } = require('child_process');
const os = require('os');
const path = require('path');
const { createClient } = require('@supabase/supabase-js');
const log = require('./js/log.js');
const { startTicketing } = require('./js/function.js');

console.log('Starting standalone backend server...');

// --- Supabase Setup ---
const supabaseUrl = 'https://rragqirpzaedsdfnlecx.supabase.co';
const supabaseServiceKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InJyYWdxaXJwemFlZHNkZm5sZWN4Iiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc1NTI3NjUyOSwiZXhwIjoyMDcwODUyNTI5fQ.wunIEo_P7EZHi_gedRVWJ6grRMuRJhvEA1GKZgYgVRI';
const supabase = createClient(supabaseUrl, supabaseServiceKey);

let chromeProcess = null;
log.init(supabase);

// --- Command Handling Functions ---
function handleLaunchBrowser(sessionId) {
    if (chromeProcess) {
        log.addErrorLog('Chrome is already running.', sessionId);
        return;
    }
    try {
        log.addLog("Launching user's local Chrome in debugging mode...", sessionId);
        const userDataDir = path.join(os.tmpdir(), 'autoticketing-chrome-profile');
        let chromePath;
        if (process.platform === 'darwin') {
            chromePath = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
        } else if (process.platform === 'win32') {
            chromePath = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
        } else { throw new Error('Unsupported OS'); }
        
        const args = ['--remote-debugging-port=9222', `--user-data-dir=${userDataDir}`, 'https://ticket.interpark.com/Gate/TPLogin.asp'];
        chromeProcess = spawn(chromePath, args, { detached: true, stdio: 'ignore' });
        chromeProcess.unref();
        chromeProcess.on('error', (err) => {
            log.addErrorLog(`Failed to launch Chrome: ${err.message}`, sessionId);
            chromeProcess = null;
        });
    } catch (error) {
        log.addErrorLog(`Failed to launch Chrome: ${error.message}`, sessionId);
    }
}

function handleStartAutomation(sessionId, payload) {
    try {
        const { url, seat, date, notificationEmail } = payload; // notificationEmail 추출
        const productId = url.split('/').pop();
        startTicketing(productId, seat, date, sessionId, notificationEmail); // 함수로 전달
    } catch (error) {
        log.addErrorLog(`Failed to start automation: ${error.message}`, sessionId);
    }
}

// --- Supabase Realtime Listener ---
const channel = supabase.channel('commands');
channel
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'commands' }, (payload) => {
        console.log('New command received!', payload.new);
        const { session_id, command, payload: cmdPayload } = payload.new;
        if (command === 'launch-browser') {
            handleLaunchBrowser(session_id);
        } else if (command === 'start-automation') {
            handleStartAutomation(session_id, cmdPayload);
        }
    })
    .subscribe((status, err) => {
        console.log('Supabase subscription status:', status);
        if (err) console.error('Supabase subscription error:', err);
        if (status === 'SUBSCRIBED') {
            console.log('✅ Backend is online and listening for commands via Supabase!');
        }
    });

console.log('Backend server is running and waiting for commands.');
