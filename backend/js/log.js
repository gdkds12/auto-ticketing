let supabase;

function init(supabaseClient) {
  supabase = supabaseClient;
}

async function addLog(msg, sessionId) {
  console.log(`[INFO] - ${msg}`);
  if (supabase && sessionId) {
    const { error } = await supabase.from('logs').insert({ 
      session_id: sessionId,
      level: 'INFO',
      message: msg 
    });
    if (error) console.error('Supabase log insert error:', error);
  }
}

async function addErrorLog(msg, sessionId) {
  console.error(`[ERROR] - ${msg}`);
  if (supabase && sessionId) {
    const { error } = await supabase.from('logs').insert({ 
      session_id: sessionId,
      level: 'ERROR',
      message: msg 
    });
    if (error) console.error('Supabase log insert error:', error);
  }
}

module.exports = {
  init,
  addLog,
  addErrorLog
};