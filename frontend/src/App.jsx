import React, { useState, useEffect } from 'react';
import { Terminal, Send, Server, Database } from 'lucide-react';
import axios from 'axios';

function App() {
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState([]);
  const [backendStatus, setBackendStatus] = useState('Checking...');

  // Check if the FastAPI backend is running when the app loads
  useEffect(() => {
    axios.get('http://localhost:8000/api/health')
      .then(res => setBackendStatus(`Connected to ${res.data.engine}`))
      .catch(() => setBackendStatus('Disconnected'));
  }, []);

  const handleSendMessage = async (e) => {
    e.preventDefault();
    if (!input.trim()) return;

    // 1. Add the user's message to the UI
    const userMessage = { role: 'user', text: input };
    setMessages(prev => [...prev, userMessage]);
    const currentInput = input;
    setInput('');

    // 2. Send the message to your FastAPI backend
    try {
      const response = await axios.post('http://localhost:8000/api/chat', { prompt: currentInput });
      
      const aiMessage = {
        role: 'assistant',
        text: response.data.explanation,
        sql: response.data.sql_query,
        cost: response.data.execution_cost
      };
      
      // 3. Add the AI's response to the UI
      setMessages(prev => [...prev, aiMessage]);
    } catch (error) {
      setMessages(prev => [...prev, { role: 'assistant', text: 'Error connecting to the Python backend. Is it running?' }]);
    }
  };

  return (
    <div className="flex flex-col h-screen bg-slate-900 text-slate-100 font-sans">
      {/* Header Area */}
      <header className="flex items-center justify-between px-6 py-4 bg-slate-900 border-b border-slate-800">
        <div className="flex items-center gap-3">
          <Terminal className="text-emerald-400 w-6 h-6" />
          <h1 className="text-xl font-bold tracking-tight">Agentic SQL Optimizer</h1>
        </div>
        <div className="flex items-center gap-2 text-sm text-slate-400">
          <Server className="w-4 h-4" />
          <span>API Status: <span className={backendStatus.includes('Connected') ? "text-emerald-400 font-medium" : "text-red-400 font-medium"}>{backendStatus}</span></span>
        </div>
      </header>

      {/* Chat Messages Area */}
      <main className="flex-1 overflow-y-auto p-6 space-y-4 max-w-4xl w-full mx-auto">
        {messages.length === 0 && (
          <div className="text-center py-20 text-slate-500">
            <Database className="w-12 h-12 mx-auto mb-4 opacity-40" />
            <p className="text-lg">Type your data request below.</p>
            <p className="text-sm opacity-60">The backend will return a mock response for now.</p>
          </div>
        )}
        
        {messages.map((msg, i) => (
          <div key={i} className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}>
            <div className={`max-w-2xl px-4 py-3 rounded-xl shadow-md ${msg.role === 'user' ? 'bg-emerald-600 text-white' : 'bg-slate-800 border border-slate-700'}`}>
              <p className="text-sm leading-relaxed whitespace-pre-wrap">{msg.text}</p>
              
              {/* Display SQL Code Block if available */}
              {msg.sql && (
                <div className="mt-3 font-mono text-xs bg-slate-950 p-3 rounded border border-slate-800 overflow-x-auto text-emerald-400">
                  <pre>{msg.sql}</pre>
                </div>
              )}
            </div>
          </div>
        ))}
      </main>

      {/* Input Form Area */}
      <footer className="border-t border-slate-800 p-4 bg-slate-900/50 backdrop-blur">
        <form onSubmit={handleSendMessage} className="max-w-4xl mx-auto flex gap-3">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask for a query (e.g., Get all active users)..."
            className="flex-1 bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-slate-100 placeholder-slate-600 focus:outline-none focus:border-emerald-500 transition-colors text-sm"
          />
          <button type="submit" className="bg-emerald-600 hover:bg-emerald-500 active:bg-emerald-700 text-white px-5 py-3 rounded-xl transition-colors flex items-center justify-center shadow-lg">
            <Send className="w-4 h-4" />
          </button>
        </form>
      </footer>
    </div>
  );
}

export default App;