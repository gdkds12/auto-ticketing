let supabase;

function init(supabaseClient) {
  supabase = supabaseClient;
}

// function.js에서 Supabase 클라이언트를 재사용할 수 있도록 getter 함수 추가
function getSupabase() {
  return supabase;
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
  getSupabase, // getter 함수 export
  addLog,
  addErrorLog
};
