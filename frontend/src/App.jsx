import React, { useState, useEffect } from 'react';

export default function App() {
  // --- 1. STATE MANAGEMENT ---
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [loading, setLoading] = useState(true);
  const [authMode, setAuthMode] = useState('signin'); 

  // Auth form states
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [userName, setUserName] = useState('');

  // Persisted Display Identity
  const [activeName, setActiveName] = useState('User');
  const [activeEmail, setActiveEmail] = useState('');

  // Chat & Sidebar states
  const [chats, setChats] = useState([]);
  const [currentChatId, setCurrentChatId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');

  // --- 2. LIFECYCLE INITIALIZATION ---
  useEffect(() => {
    const token = localStorage.getItem('token');
    const storedName = localStorage.getItem('user_name');
    const storedEmail = localStorage.getItem('user_email');

    if (token) {
      setIsLoggedIn(true);
      setActiveName(storedName || 'User');
      setActiveEmail(storedEmail || '');
      fetchChats(token);
    }
    setLoading(false);
  }, []);

  const fetchChats = async (tokenOverride = null) => {
    const token = tokenOverride || localStorage.getItem('token');
    if (!token) return;

    try {
      const res = await fetch('http://127.0.0.1:8000/chats', {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        setChats(data);
      }
    } catch (err) {
      console.error("Could not fetch sidebar history:", err);
    }
  };

  // --- 3. AUTHENTICATION HANDLERS ---
  const handleAuth = async (e) => {
    e.preventDefault();
    try {
      const endpoint = authMode === 'signin' ? '/login' : '/register';
      const payload = authMode === 'signin'
        ? { email, password }
        : { name: userName, email, password };

      const res = await fetch(`http://127.0.0.1:8000${endpoint}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      const data = await res.json();

      if (res.ok && data.token) {
        localStorage.setItem('token', data.token);
        localStorage.setItem('user_name', data.name);
        localStorage.setItem('user_email', data.email);
        
        setActiveName(data.name);
        setActiveEmail(data.email);
        setIsLoggedIn(true);
        fetchChats(data.token);
      } else {
        alert(data.detail || "Authentication failed.");
      }
    } catch (err) {
      alert("Could not connect to backend server. Ensure FastAPI is running on port 8000.");
    }
  };

  const handleLogout = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('user_name');
    localStorage.removeItem('user_email');
    
    setIsLoggedIn(false);
    setActiveName('User');
    setActiveEmail('');
    setChats([]);
    setMessages([]);
    setCurrentChatId(null);
  };

  // --- 4. SIDEBAR ACTIONS ---
  const createNewChat = () => {
    setCurrentChatId(null);
    setMessages([]);
  };

  const loadChat = async (chatId) => {
    setCurrentChatId(chatId);
    try {
      const res = await fetch(`http://127.0.0.1:8000/chats/${chatId}`, {
        headers: { 'Authorization': `Bearer ${localStorage.getItem('token')}` }
      });
      if (res.ok) {
        const data = await res.json();
        setMessages(data.messages || []);
      }
    } catch (err) {
      console.error("Could not load selected conversation:", err);
    }
  };

  // --- 5. AI GENERATION HANDLER ---
  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!input.trim()) return;

    const userMessage = { role: 'user', content: input };
    const updatedHistory = [...messages, userMessage];
    setMessages(updatedHistory);
    setInput('');

    try {
      const res = await fetch('http://127.0.0.1:8000/generate', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${localStorage.getItem('token')}`
        },
        body: JSON.stringify({
          chat_id: currentChatId,
          messages: updatedHistory
        })
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.detail || `HTTP Error ${res.status}`);
      }

      const data = await res.json();

      let cleanSql = (data.sql || "")
        .replace(/```sql/gi, '')
        .replace(/```/g, '')
        .trim();

      setMessages(prev => [...prev, { role: 'assistant', content: cleanSql }]);

      if (!currentChatId && data.chat_id) {
        setCurrentChatId(data.chat_id);
        fetchChats();
      }

    } catch (err) {
      setMessages(prev => [...prev, { role: 'assistant', content: `-- Error: ${err.message}` }]);
    }
  };

  if (loading) return <div className="min-h-screen bg-[#030303]" />;

  // --- 6. MASTER JSX RENDER ---
  return (
    <div className="flex h-screen w-full bg-[#030303] text-gray-200 overflow-hidden font-sans">
      
      {!isLoggedIn ? (
        /* ================= AUTHENTICATION VIEW ================= */
        <div className="flex w-full h-screen items-center justify-center p-4">
          <div className="w-full max-w-sm p-8 bg-[#0a0a0a] border border-white/10 rounded-3xl shadow-2xl">
            <h1 className="text-xl font-black text-center mb-6 tracking-widest text-blue-500">SQL GENERATOR</h1>
            
            <div className="flex bg-black p-1 rounded-xl mb-6 border border-white/5">
              <button 
                type="button" 
                onClick={() => setAuthMode('signin')} 
                className={`flex-1 py-2 text-xs font-bold rounded-lg transition-all ${authMode === 'signin' ? 'bg-blue-600 text-white' : 'text-gray-500'}`}
              >
                SIGN IN
              </button>
              <button 
                type="button" 
                onClick={() => setAuthMode('signup')} 
                className={`flex-1 py-2 text-xs font-bold rounded-lg transition-all ${authMode === 'signup' ? 'bg-blue-600 text-white' : 'text-gray-500'}`}
              >
                REGISTER
              </button>
            </div>

            <form onSubmit={handleAuth} className="space-y-4">
              {authMode === 'signup' && (
                <input 
                  type="text" 
                  placeholder="Full Name" 
                  value={userName} 
                  onChange={e => setUserName(e.target.value)} 
                  className="w-full bg-black p-3.5 rounded-xl border border-white/10 text-sm focus:border-blue-500 focus:outline-none text-white" 
                  required 
                />
              )}
              <input 
                type="email" 
                placeholder="Email" 
                value={email} 
                onChange={e => setEmail(e.target.value)} 
                className="w-full bg-black p-3.5 rounded-xl border border-white/10 text-sm focus:border-blue-500 focus:outline-none text-white" 
                required 
              />
              <input 
                type="password" 
                placeholder="Password" 
                value={password} 
                onChange={e => setPassword(e.target.value)} 
                className="w-full bg-black p-3.5 rounded-xl border border-white/10 text-sm focus:border-blue-500 focus:outline-none text-white" 
                required 
              />
              
              <button 
                type="submit" 
                className="w-full bg-blue-600 p-3.5 rounded-xl font-bold text-xs tracking-wider uppercase hover:bg-blue-500 transition-all shadow-lg shadow-blue-600/30 text-white active:scale-95"
              >
                {authMode === 'signin' ? 'Enter Workspace' : 'Create Account'}
              </button>
            </form>
          </div>
        </div>

      ) : (

        /* ================= WORKSPACE CHAT VIEW ================= */
        <div className="flex w-full h-full">
          
          {/* LEFT SIDEBAR */}
          <aside className="w-64 bg-[#080808] border-r border-white/10 flex-col justify-between p-4 hidden md:flex">
            <div className="space-y-4 overflow-y-auto">
              <button 
                onClick={createNewChat} 
                className="w-full bg-blue-600/10 border border-blue-500/30 text-blue-400 font-bold p-3 rounded-xl flex items-center justify-center gap-2 hover:bg-blue-600 hover:text-white transition-all text-xs tracking-wider uppercase active:scale-95"
              >
                + New Query
              </button>

              <div className="space-y-1 pt-2">
                <p className="text-[10px] font-bold text-gray-500 px-2 tracking-widest uppercase">Saved Chats</p>
                {chats.length === 0 ? (
                  <p className="text-xs text-gray-600 px-2 italic py-2">No history yet</p>
                ) : (
                  chats.map(chat => (
                    <button 
                      key={chat.id} 
                      onClick={() => loadChat(chat.id)} 
                      className={`w-full text-left p-3 rounded-xl text-xs truncate transition-all block ${currentChatId === chat.id ? 'bg-white/10 text-white font-bold' : 'text-gray-400 hover:bg-white/5'}`}
                    >
                      {chat.title}
                    </button>
                  ))
                )}
              </div>
            </div>

            <div className="pt-4 border-t border-white/10 flex items-center justify-between">
              <div className="flex items-center gap-2 overflow-hidden" title={activeEmail}>
                <div className="w-7 h-7 rounded-full bg-blue-600 flex items-center justify-center font-black text-xs text-white uppercase flex-shrink-0">
                  {activeName ? activeName[0] : 'U'}
                </div>
                <span className="text-xs font-bold truncate text-gray-300">{activeName}</span>
              </div>
              <button onClick={handleLogout} className="text-[10px] text-red-400 hover:underline font-bold uppercase tracking-wider">Logout</button>
            </div>
          </aside>

          {/* MAIN CHAT STAGE */}
          <div className="flex-1 flex flex-col h-full bg-[#030303]">
            
            <header className="p-4 border-b border-white/10 flex justify-between items-center bg-[#030303]">
              <span className="font-black tracking-widest text-blue-500 text-xs">SQL GENERATOR</span>
              <span className="text-[10px] bg-white/5 px-2.5 py-1 rounded border border-white/5 text-gray-400 font-mono">LLAMA 3.1</span>
            </header>

            <main className="flex-1 overflow-y-auto p-4 md:p-8 space-y-6 max-w-4xl mx-auto w-full">
              {messages.length === 0 && (
                <div className="h-full flex flex-col items-center justify-center text-center opacity-30 space-y-2 select-none">
                  <p className="text-base font-bold">Workspace Ready</p>
                  <p className="text-xs max-w-sm">Describe your database tables, requirements, or paste existing schemas below to generate queries.</p>
                </div>
              )}

              {messages.map((m, i) => (
                <div key={i} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                  <div className={`p-4 rounded-2xl max-w-[85%] text-sm ${m.role === 'user' ? 'bg-blue-600 text-white font-sans' : 'bg-[#111] border border-white/10 font-mono text-green-400 overflow-x-auto shadow-2xl select-text'}`}>
                    <pre className="whitespace-pre-wrap font-inherit m-0 leading-relaxed">{m.content}</pre>
                  </div>
                </div>
              ))}
            </main>

            <footer className="p-4 md:p-6 border-t border-white/10 bg-[#050505]">
              <form onSubmit={handleSubmit} className="max-w-4xl mx-auto flex gap-2">
                <input 
                  value={input} 
                  onChange={(e) => setInput(e.target.value)} 
                  className="flex-1 bg-[#141414] px-4 py-3.5 rounded-2xl border border-white/10 text-sm focus:outline-none focus:border-blue-500 transition-all text-gray-100" 
                  placeholder="Ask AI for SQL..." 
                />
                <button 
                  type="submit" 
                  className="bg-blue-600 hover:bg-blue-500 text-white px-6 rounded-2xl font-bold text-xs tracking-wider uppercase transition-all shadow-lg shadow-blue-600/20 active:scale-95"
                >
                  Generate
                </button>
              </form>
            </footer>

          </div>
        </div>
      )}
    </div>
  );
}