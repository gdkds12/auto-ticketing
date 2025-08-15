const { contextBridge } = require('electron');

// Expose Supabase keys securely to the renderer process
contextBridge.exposeInMainWorld('electronAPI', {
    supabaseUrl: 'https://rragqirpzaedsdfnlecx.supabase.co',
    supabaseAnonKey: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InJyYWdxaXJwemFlZHNkZm5sZWN4Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTUyNzY1MjksImV4cCI6MjA3MDg1MjUyOX0.wSe835ltWDjQ8OLk5HnCNnOYqC-YymaqS9ekvBVdX5I'
});
