const { createClient } = require('@supabase/supabase-js');

const supabaseUrl = 'https://rragqirpzaedsdfnlecx.supabase.co';
const supabaseServiceKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InJyYWdxaXJwemFlZHNkZm5sZWN4Iiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc1NTI3NjUyOSwiZXhwIjoyMDcwODUyNTI5fQ.wunIEo_P7EZHi_gedRVWJ6grRMuRJhvEA1GKZgYgVRI';
const supabase = createClient(supabaseUrl, supabaseServiceKey);

console.log('Attempting to connect to Supabase for a simple test...');

const channel = supabase.channel('test-channel');

channel
    .on('postgres_changes', { event: '*', schema: 'public', table: 'commands' }, (payload) => {
        console.log('✅ Test successful! Received a change from Supabase:', payload.new);
    })
    .subscribe((status, err) => {
        console.log('Subscription status:', status);
        if (err) {
            console.error('Subscription error:', err);
        }
        if (status === 'SUBSCRIBED') {
            console.log('✅✅✅ Connection successful! The network is fine.');
            console.log('You can stop this script now with Ctrl+C.');
        }
        if (status === 'TIMED_OUT') {
            console.error('❌❌❌ Test failed. The connection timed out.');
            console.error('This strongly suggests a firewall or network issue is blocking the connection.');
        }
    });

// Keep the script running for a minute to allow connection
setTimeout(() => {}, 60000);
