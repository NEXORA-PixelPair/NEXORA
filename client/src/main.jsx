import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import {
  Activity, ArrowRight, ArrowUpRight, Eye, EyeOff, Mail, BookOpen, Bot, Check, ChevronRight, ChevronDown, CircleHelp,
  Code2, Database, FileCheck2, FileText, FolderKanban, Github, Lightbulb, Rocket,
  LayoutDashboard, LockKeyhole, LogOut, Menu, Moon, Sun, Plus, RefreshCw, Search, Send,
  Settings, ShieldCheck, Sparkles, Target, Users, X, AlertTriangle, Bell, Bug, Trash2, Pencil
} from 'lucide-react';
import './styles.css';

const API = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';
const WELCOME_CHAT = { role: 'assistant', text: 'Welcome to NEXORA Intelligence. Ask about your project memory, repository reports, unresolved work or a handover.' };

function readStorage(key, fallback = '') {
  try { return localStorage.getItem(key) ?? fallback; } catch { return fallback; }
}
function writeStorage(key, value) {
  try { localStorage.setItem(key, value); } catch {}
}
function removeStorage(key) {
  try { localStorage.removeItem(key); } catch {}
}

function App() {
  const [introVisible, setIntroVisible] = useState(true);
  const finishIntro = useCallback(() => setIntroVisible(false), []);
  const [token, setToken] = useState(() => readStorage('nexora_token', ''));
  const [user, setUser] = useState(null);
  const [mode, setMode] = useState('account');
  const [workspace, setWorkspace] = useState(null);
  const [page, setPage] = useState('Overview');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [authTab, setAuthTab] = useState('login');
  const [authForm, setAuthForm] = useState({ name: '', email: '', password: '' });
  const [projectForm, setProjectForm] = useState({ name: '', description: '' });
  const [repositoryList, setRepositoryList] = useState([]);
  const [repoSearch, setRepoSearch] = useState('');
  const [managedRepoSelection, setManagedRepoSelection] = useState([]);
  const [githubStatus, setGithubStatus] = useState({ connected: false, login: null });
  const [selectedReport, setSelectedReport] = useState(null);
  const [question, setQuestion] = useState('');
  const [floatingBotOpen, setFloatingBotOpen] = useState(false);
  const [floatingBotInput, setFloatingBotInput] = useState('');
  const [floatingBotChat, setFloatingBotChat] = useState([{ role: 'assistant', text: 'Hi! I’m NEXORA Bot. Ask me about your project workspace.' }]);
  const [floatingBotBusy, setFloatingBotBusy] = useState(false);

  const [chat, setChat] = useState([WELCOME_CHAT]);
  const [sources, setSources] = useState([]);
  const [sourceForm, setSourceForm] = useState({ name: '', content: '', type: 'Project document', projectId: '' });
  const [analysisResult, setAnalysisResult] = useState(null);
  const [analysisBusy, setAnalysisBusy] = useState(false);
  const [reconstruction, setReconstruction] = useState(null);
  const [reconstructionBusy, setReconstructionBusy] = useState(false);
  const [mobileNav, setMobileNav] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [commandQuery, setCommandQuery] = useState('');
  const [theme, setTheme] = useState(() => readStorage('nexora_theme', 'dark'));
  const [tourOpen, setTourOpen] = useState(false);
  const [chatTyping, setChatTyping] = useState(false);
  const [voiceListening, setVoiceListening] = useState(false);
  const speechRef = useRef(null);
  const streamTimerRef = useRef(null);
  const [profileOpen, setProfileOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [notificationSound, setNotificationSound] = useState(() => readStorage('nexora_notification_sound', 'on') !== 'off');
  const previousNotificationIds = useRef(null);
  const [handoverRequests, setHandoverRequests] = useState([]);
  const [handoverForm, setHandoverForm] = useState({ recipientEmail: '', repoFullName: '', message: '' });
  const profileMenuRef = useRef(null);

  const headers = useCallback((activeToken = token) => ({
    'Content-Type': 'application/json',
    ...(activeToken ? { Authorization: `Bearer ${activeToken}` } : {})
  }), [token]);

  const api = useCallback(async (path, options = {}, overrideToken = null) => {
    const activeToken = overrideToken ?? token;
    const response = await fetch(`${API}${path}`, {
      ...options,
      headers: { ...headers(activeToken), ...(options.headers || {}) }
    });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) {
      if (response.status === 404 && !body.message) {
        throw new Error('Handover API not found on the live backend (404). The backend deployment is outdated; redeploy the server.');
      }
      throw new Error(body.message || `Request failed (${response.status})`);
    }
    return body;
  }, [headers, token]);

  function stopVoiceAndStream() {
    if (speechRef.current) {
      try { speechRef.current.stop(); } catch {}
      speechRef.current = null;
    }
    setVoiceListening(false);
    if (streamTimerRef.current) {
      window.clearInterval(streamTimerRef.current);
      streamTimerRef.current = null;
    }
    setChatTyping(false);
  }

  function resetAccountScopedState() {
    stopVoiceAndStream();
    setWorkspace(null); setUser(null); setMode('account'); setPage('Overview');
    setRepositoryList([]); setRepoSearch(''); setManagedRepoSelection([]);
    setGithubStatus({ connected: false, login: null });
    setSelectedReport(null); setQuestion(''); setChat([WELCOME_CHAT]); setSources([]);
    setSourceForm({ name: '', content: '', type: 'Project document', projectId: '' });
    setAnalysisResult(null); setAnalysisBusy(false); setReconstruction(null); setReconstructionBusy(false);
    setProjectForm({ name: '', description: '' });
    setAuthForm({ name: '', email: '', password: '' }); setAuthTab('login'); setBusy(false);
    setProfileOpen(false); setMobileNav(false); setNotifications([]); setHandoverRequests([]);
    previousNotificationIds.current = null;
  }

  function establishSession(result) {
    resetAccountScopedState();
    writeStorage('nexora_token', result.token);
    setToken(result.token); setUser(result.user); setMode(result.user.mode || 'account');
    setPage('Overview'); setNotice('Your NEXORA workspace is ready.');
  }

  async function loadWorkspace(activeToken = token) {
    if (!activeToken) return;
    const stillCurrent = () => readStorage('nexora_token', '') === activeToken;
    const data = await api('/workspace', {}, activeToken);
    if (!stillCurrent()) return;
    setWorkspace(data); setUser(data.user); setMode(data.mode || 'account');
    if (data.mode === 'account') {
      const gh = await api('/github/status', {}, activeToken).catch(() => ({ connected: false }));
      if (!stillCurrent()) return;
      setGithubStatus(gh);
    } else {
      setGithubStatus({ connected: false, login: null });
    }
    const src = await api('/sources', {}, activeToken).catch(() => []);
    if (!stillCurrent()) return;
    setSources(Array.isArray(src) ? src : []);
  }

  useEffect(() => () => stopVoiceAndStream(), []);

  useEffect(() => {
    if (!token || !workspace || !user) return;
    const identity = user.id || user._id || user.email || 'account';
    if (!readStorage(`nexora_tour_seen_${identity}`)) setTourOpen(true);
    const saved = readStorage(`nexora_chat_history_${identity}`);
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length) setChat(parsed);
      } catch {}
    }
  }, [token, workspace, user]);

  useEffect(() => {
    if (user) {
      const identity = user.id || user._id || user.email || 'account';
      writeStorage(`nexora_chat_history_${identity}`, JSON.stringify(chat.slice(-80)));
    }
  }, [chat, user]);

  function closeTour() {
    const identity = user?.id || user?._id || user?.email || 'account';
    writeStorage(`nexora_tour_seen_${identity}`, '1');
    setTourOpen(false);
  }

  function startVoiceInput() {
    const Speech = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Speech) { setNotice('Voice input is not supported in this browser. Use Chrome or Edge.'); return; }
    try {
      stopVoiceAndStream();
      const r = new Speech();
      speechRef.current = r;
      r.lang = 'en-US'; r.interimResults = true; r.continuous = false;
      r.onstart = () => setVoiceListening(true);
      r.onresult = e => {
        let t = '';
        for (let i = e.resultIndex; i < e.results.length; i++) t += e.results[i][0].transcript;
        setQuestion(t);
      };
      r.onerror = e => { setNotice(`Voice input error: ${e.error}`); setVoiceListening(false); };
      r.onend = () => setVoiceListening(false);
      r.start();
    } catch {
      setNotice('Microphone blocked. Allow microphone permission.');
      setVoiceListening(false);
    }
  }

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const loginCode = params.get('code');
    if (window.location.pathname === '/auth/complete' && loginCode) {
      window.history.replaceState({}, '', '/');
      fetch(`${API}/auth/exchange`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: loginCode })
      })
        .then(async response => {
          const result = await response.json();
          if (!response.ok) throw new Error(result.message || 'Google sign-in failed.');
          return result;
        })
        .then(result => establishSession(result))
        .catch(error => setNotice(error.message));
    }
    const authError = params.get('authError');
    const ghError = params.get('githubError');
    if (authError || ghError) setNotice(authError || ghError);
    if (params.get('github') === 'connected') {
      setNotice('GitHub connected. Loading your repositories...');
      setPage('Repositories');
      window.history.replaceState({}, '', '/');
      const sessionToken = readStorage('nexora_token', '');
      if (sessionToken) {
        api('/github/repos', {}, sessionToken)
          .then(result => {
            setRepositoryList(result.repositories || []);
            setGithubStatus({ connected: true, login: result.login || null });
            setNotice([`${result.count || 0} repositories loaded from GitHub.`, ...(result.warnings || [])].join(' '));
          })
          .catch(error => setNotice(error.message));
      }
    }
  }, [api]);

  useEffect(() => {
    const handleShortcut = e => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandOpen(v => { setCommandQuery(''); return !v; });
      }
      if (e.key === 'Escape') { setCommandOpen(false); setProfileOpen(false); }
    };
    window.addEventListener('keydown', handleShortcut);
    return () => window.removeEventListener('keydown', handleShortcut);
  }, []);

  useEffect(() => {
    let audioContext;
    const playClickTone = event => {
      const target = event.target?.closest?.('button, a, [role="button"], .nav-link');
      if (!target) return;
      try {
        const AudioContextClass = window.AudioContext || window.webkitAudioContext;
        if (!AudioContextClass) return;
        audioContext ||= new AudioContextClass();
        if (audioContext.state === 'suspended') audioContext.resume();
        const now = audioContext.currentTime;
        const oscillator = audioContext.createOscillator();
        const gain = audioContext.createGain();
        oscillator.type = 'sine';
        oscillator.frequency.setValueAtTime(740, now);
        oscillator.frequency.exponentialRampToValueAtTime(1120, now + .075);
        gain.gain.setValueAtTime(.0001, now);
        gain.gain.exponentialRampToValueAtTime(.035, now + .012);
        gain.gain.exponentialRampToValueAtTime(.0001, now + .16);
        oscillator.connect(gain);
        gain.connect(audioContext.destination);
        oscillator.start(now);
        oscillator.stop(now + .17);
      } catch {}
    };
    document.addEventListener('click', playClickTone, true);
    return () => {
      document.removeEventListener('click', playClickTone, true);
      audioContext?.close?.();
    };
  }, []);

  useEffect(() => {
    const frame = document.querySelector('.app-frame');
    if (!frame) return;
    let lastX = 0;
    let lastY = 0;
    let lastSpark = 0;
    const move = event => {
      const x = event.clientX / window.innerWidth;
      const y = event.clientY / window.innerHeight;
      frame.style.setProperty('--mouse-x', `${x * 100}%`);
      frame.style.setProperty('--mouse-y', `${y * 100}%`);
      frame.style.setProperty('--parallax-x', `${(x - 0.5) * 16}px`);
      frame.style.setProperty('--parallax-y', `${(y - 0.5) * 12}px`);
      const now = performance.now();
      const dx = event.clientX - lastX;
      const dy = event.clientY - lastY;
      if (now - lastSpark > 24 && Math.hypot(dx, dy) > 2) {
        lastSpark = now;
        const spark = document.createElement('i');
        spark.className = 'nexora-cursor-spark';
        spark.style.left = `${event.clientX - dx * .35 + (Math.random() - .5) * 13}px`;
        spark.style.top = `${event.clientY - dy * .35 + (Math.random() - .5) * 13}px`;
        spark.style.setProperty('--spark-size', `${2 + Math.random() * 4}px`);
        spark.style.setProperty('--spark-drift-x', `${(Math.random() - .5) * 34 - dx * .12}px`);
        spark.style.setProperty('--spark-drift-y', `${(Math.random() - .5) * 34 - dy * .12}px`);
        document.body.appendChild(spark);
        window.setTimeout(() => spark.remove(), 720);
      }
      lastX = event.clientX;
      lastY = event.clientY;
    };
    window.addEventListener('mousemove', move, { passive: true });
    return () => {
      window.removeEventListener('mousemove', move);
      document.querySelectorAll('.nexora-cursor-spark').forEach(spark => spark.remove());
    };
  }, [token, workspace, page]);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    writeStorage('nexora_theme', theme);
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'light' ? '#F2F5F2' : '#001317');
  }, [theme]);

  useEffect(() => {
    if (!profileOpen) return;
    const closeOnOutside = event => { if (!profileMenuRef.current?.contains(event.target)) setProfileOpen(false); };
    document.addEventListener('mousedown', closeOnOutside);
    return () => document.removeEventListener('mousedown', closeOnOutside);
  }, [profileOpen]);

  const refreshNotificationData = useCallback(async (activeToken = token) => {
    if (!activeToken || readStorage('nexora_token', '') !== activeToken) return;
    try {
      const [n, h] = await Promise.all([
        api('/notifications', {}, activeToken).catch(() => []),
        api('/handover-requests', {}, activeToken).catch(() => [])
      ]);
      if (readStorage('nexora_token', '') !== activeToken) return;
      const incoming = Array.isArray(n) ? n : [];
      const ids = incoming.map(item => String(item.id ?? item._id ?? item.createdAt ?? item.title));
      const previous = previousNotificationIds.current;
      if (previous !== null && notificationSound && ids.some(id => !previous.includes(id))) {
        try {
          const AudioCtx = window.AudioContext || window.webkitAudioContext;
          if (AudioCtx) {
            const ctx = new AudioCtx();
            const now = ctx.currentTime;
            [880, 1175].forEach((freq, index) => {
              const oscillator = ctx.createOscillator();
              const gain = ctx.createGain();
              oscillator.type = 'sine';
              oscillator.frequency.value = freq;
              gain.gain.setValueAtTime(0.0001, now + index * 0.11);
              gain.gain.exponentialRampToValueAtTime(0.12, now + index * 0.11 + 0.015);
              gain.gain.exponentialRampToValueAtTime(0.0001, now + index * 0.11 + 0.18);
              oscillator.connect(gain);
              gain.connect(ctx.destination);
              oscillator.start(now + index * 0.11);
              oscillator.stop(now + index * 0.11 + 0.2);
            });
            window.setTimeout(() => ctx.close().catch(() => {}), 700);
          }
        } catch {}
      }
      previousNotificationIds.current = ids;
      setNotifications(incoming);
      setHandoverRequests(Array.isArray(h) ? h : []);
    } catch {}
  }, [api, notificationSound, token]);

  useEffect(() => {
    if (!token) return;
    refreshNotificationData(token);
    const poll = window.setInterval(() => refreshNotificationData(token), 15000);
    return () => window.clearInterval(poll);
  }, [refreshNotificationData, token]);

  useEffect(() => {
    if (!token) { resetAccountScopedState(); return; }
    loadWorkspace(token).catch(error => {
      if (readStorage('nexora_token', '') !== token) return;
      setNotice(error.message);
      removeStorage('nexora_token');
      setToken('');
      resetAccountScopedState();
    });
  }, [token]);

  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(''), 5200);
    return () => clearTimeout(t);
  }, [notice]);

  async function submitEmailAuth(event) {
    event.preventDefault(); setBusy(true);
    try {
      const endpoint = authTab === 'register' ? '/auth/register' : '/auth/login';
      const result = await api(endpoint, { method: 'POST', body: JSON.stringify(authForm) });
      establishSession(result);
    } catch (error) { setNotice(error.message); } finally { setBusy(false); }
  }
  async function startMock() {
    setBusy(true);
    try { const result = await api('/auth/mock', { method: 'POST', body: '{}' }); establishSession(result); }
    catch (error) { setNotice(error.message); } finally { setBusy(false); }
  }
  function signOut() {
    removeStorage('nexora_token');
    setToken('');
    resetAccountScopedState();
    setNotice('You have been signed out.');
  }
  async function refresh() {
    try { await loadWorkspace(); await refreshNotificationData(); }
    catch (error) { setNotice(error.message); }
  }
  async function sendHandoverRequest(event) {
    event.preventDefault(); setBusy(true);
    try {
      await api('/handover-requests', { method: 'POST', body: JSON.stringify(handoverForm) });
      setHandoverForm({ recipientEmail: '', repoFullName: '', message: '' });
      await refreshNotificationData(); setNotice('Handover request sent.');
    } catch (error) { setNotice(error.message); } finally { setBusy(false); }
  }
  async function respondHandover(id, action) {
    try { await api(`/handover-requests/${id}/respond`, { method: 'PATCH', body: JSON.stringify({ action }) }); await refreshNotificationData(); setNotice(`Request ${action}.`); }
    catch (error) { setNotice(error.message); }
  }
  async function completeHandover(id) {
    try { await api(`/handover-requests/${id}/complete`, { method: 'PATCH', body: '{}' }); await refreshNotificationData(); setNotice('Handover marked complete.'); }
    catch (error) { setNotice(error.message); }
  }
  async function markNotificationRead(id) {
    try { await api(`/notifications/${id}/read`, { method: 'PATCH', body: '{}' }); await refreshNotificationData(); }
    catch (error) { setNotice(error.message); }
  }
  async function markAllNotificationsRead() {
    try { await api('/notifications/read-all', { method: 'PATCH', body: '{}' }); await refreshNotificationData(); }
    catch (error) { setNotice(error.message); }
  }
  async function createProject(event) {
    event.preventDefault(); setBusy(true);
    try {
      await api('/projects', { method: 'POST', body: JSON.stringify(projectForm) });
      setProjectForm({ name: '', description: '' });
      await refresh(); setPage('Projects'); setNotice('Project created.');
    } catch (error) { setNotice(error.message); } finally { setBusy(false); }
  }
  async function updateProject(id, patch) {
    setBusy(true);
    try {
      await api(`/projects/${id}`, { method: 'PATCH', body: JSON.stringify(patch) });
      await refresh(); setNotice('Project updated.');
    } catch (error) { setNotice(error.message); } finally { setBusy(false); }
  }
  async function deleteProject(id) {
    setBusy(true);
    try {
      await api(`/projects/${id}`, { method: 'DELETE' });
      await refresh(); setNotice('Project deleted.');
    } catch (error) { setNotice(error.message); } finally { setBusy(false); }
  }
  async function startGithubConnect() {
    setBusy(true);
    try { const result = await api('/github/connect/start', { method: 'POST', body: '{}' }); window.location.href = result.authorizationUrl; }
    catch (error) { setNotice(error.message); setBusy(false); }
  }
  async function bulkGenerateReports(names) {
    if (!names?.length) { setNotice('Select repositories first.'); return; }
    const requestToken = token;
    setBusy(true); setNotice(`Generating reports for ${names.length} repositories...`);
    let completed = 0; const failed = [];
    for (const fullName of names) {
      if (readStorage('nexora_token', '') !== requestToken) return;
      try { await api('/github/report', { method: 'POST', body: JSON.stringify({ fullName }) }, requestToken); completed++; }
      catch (error) { failed.push(`${fullName}: ${error.message}`); }
    }
    if (readStorage('nexora_token', '') !== requestToken) return;
    await loadWorkspace(requestToken);
    setBusy(false);
    setNotice(`Bulk report run complete: ${completed}/${names.length} created.${failed.length ? ` Failed: ${failed.join(' | ')}` : ''}`);
    setManagedRepoSelection([]);
  }
  async function loadRepositories() {
    const requestToken = token; setBusy(true);
    try {
      const result = await api('/github/repos', {}, requestToken);
      if (readStorage('nexora_token', '') !== requestToken) return;
      setRepositoryList(result.repositories || []);
      setNotice([`${result.count ?? result.repositories?.length ?? 0} accessible repositories loaded.`, ...(result.warnings || [])].join(' '));
    } catch (error) { setNotice(error.message); } finally { setBusy(false); }
  }
  async function generateReport(fullName) {
    const requestToken = token; setBusy(true); setNotice(`Creating a pass-on report for ${fullName}...`);
    try {
      const report = await api('/github/report', { method: 'POST', body: JSON.stringify({ fullName }) }, requestToken);
      if (readStorage('nexora_token', '') !== requestToken) return;
      setSelectedReport(report);
      await loadWorkspace(requestToken);
      if (readStorage('nexora_token', '') !== requestToken) return;
      setPage('Pass-on reports');
      setNotice('Pass-on report generated and saved to your account.');
    } catch (error) { setNotice(error.message); } finally { setBusy(false); }
  }
  async function openReport(report) {
    const requestToken = token;
    try {
      const full = await api(`/reports/${report._id}`, {}, requestToken);
      if (readStorage('nexora_token', '') !== requestToken) return;
      setSelectedReport(full); setPage('Pass-on reports');
    } catch (error) { setNotice(error.message); }
  }
  async function approveReport() {
    if (!selectedReport?._id) return;
    const requestToken = token;
    try {
      const updated = await api(`/reports/${selectedReport._id}/approve`, { method: 'PATCH', body: '{}' }, requestToken);
      if (readStorage('nexora_token', '') !== requestToken) return;
      setSelectedReport(updated);
      await loadWorkspace(requestToken);
      if (readStorage('nexora_token', '') !== requestToken) return;
      setNotice('Pass-on report approved for sharing.');
    } catch (error) { setNotice(error.message); }
  }
  function startFloatingBotVoice() {
    const Speech = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Speech) { setNotice('Voice input is not supported in this browser. Use Chrome or Edge.'); return; }
    try {
      stopVoiceAndStream();
      const r = new Speech();
      speechRef.current = r;
      r.lang = 'en-US'; r.interimResults = true; r.continuous = false;
      r.onstart = () => setVoiceListening(true);
      r.onresult = e => {
        let t = '';
        for (let i = e.resultIndex; i < e.results.length; i++) t += e.results[i][0].transcript;
        if (t) setFloatingBotInput(t);
      };
      r.onerror = e => { setNotice(`Microphone error: ${e.error}`); setVoiceListening(false); };
      r.onend = () => setVoiceListening(false);
      r.start();
    } catch {
      setNotice('Microphone blocked. Allow microphone permission.');
      setVoiceListening(false);
    }
  }
  async function submitFloatingBot(event) {
    event.preventDefault(); const q = floatingBotInput.trim(); if (!q || floatingBotBusy) return;
    const activeToken = token;
    setFloatingBotInput('');
    setFloatingBotChat(prev => [...prev, { role: 'user', text: q }]);
    setFloatingBotBusy(true);
    try {
      const result = await api('/ai/ask', { method: 'POST', body: JSON.stringify({ question: q }) }, activeToken);
      if (readStorage('nexora_token', '') !== activeToken) return;
      setFloatingBotChat(prev => [...prev, { role: 'assistant', text: result.answer }]);
    } catch (e) {
      if (readStorage('nexora_token', '') === activeToken) setFloatingBotChat(prev => [...prev, { role: 'assistant', text: e.message }]);
    } finally { setFloatingBotBusy(false); }
  }
  async function submitQuestion(event) {
    event.preventDefault(); const q = question.trim(); if (!q) return;
    const requestToken = token;
    setQuestion('');
    setChat(prev => [...prev, { role: 'user', text: q }]);
    try {
      const result = await api('/ai/ask', { method: 'POST', body: JSON.stringify({ question: q }) }, requestToken);
      if (readStorage('nexora_token', '') !== requestToken) return;
      const answer = String(result.answer || 'No answer returned.');
      setChat(prev => [...prev, { role: 'assistant', text: '', sources: result.sources || [], provider: result.provider }]);
      if (streamTimerRef.current) window.clearInterval(streamTimerRef.current);
      setChatTyping(true);
      let cursor = 0;
      const step = Math.max(2, Math.ceil(answer.length / 90));
      streamTimerRef.current = window.setInterval(() => {
        cursor = Math.min(answer.length, cursor + step);
        setChat(prev => {
          const copy = [...prev];
          const last = copy[copy.length - 1];
          if (last?.role === 'assistant') copy[copy.length - 1] = { ...last, text: answer.slice(0, cursor) };
          return copy;
        });
        if (cursor >= answer.length) {
          window.clearInterval(streamTimerRef.current);
          streamTimerRef.current = null;
          setChatTyping(false);
        }
      }, 18);
    } catch (error) {
      if (readStorage('nexora_token', '') === requestToken) {
        setChatTyping(false);
        setChat(prev => [...prev, { role: 'assistant', text: error.message }]);
      }
    }
  }
  async function addSource(event) {
    event.preventDefault(); setBusy(true);
    try {
      await api('/sources', { method: 'POST', body: JSON.stringify(sourceForm) });
      setSourceForm({ name: '', content: '', type: 'Project document', projectId: '' });
      await refresh(); setPage('Project intelligence'); setNotice('Knowledge source added to this account.');
    } catch (error) { setNotice(error.message); } finally { setBusy(false); }
  }
  async function analyzeProject() {
    const requestToken = token; setAnalysisBusy(true);
    try {
      const result = await api('/ai/analyze', { method: 'POST', body: '{}' }, requestToken);
      if (readStorage('nexora_token', '') !== requestToken) return;
      setAnalysisResult(result);
      setNotice(`Analysis complete using ${result.sourceCount} knowledge source(s) and ${result.repositoryReportCount} GitHub report(s).`);
    } catch (error) { if (readStorage('nexora_token', '') === requestToken) setNotice(error.message); }
    finally { if (readStorage('nexora_token', '') === requestToken) setAnalysisBusy(false); }
  }
  async function reconstructProject() {
    const requestToken = token; setReconstructionBusy(true);
    try {
      const result = await api('/ai/reconstruct', { method: 'POST', body: '{}' }, requestToken);
      if (readStorage('nexora_token', '') !== requestToken) return;
      setReconstruction(result);
      setNotice(`Project reconstruction saved using ${result.evidenceCount} evidence source(s).`);
      await loadWorkspace(requestToken);
    } catch (error) { if (readStorage('nexora_token', '') === requestToken) setNotice(error.message); }
    finally { if (readStorage('nexora_token', '') === requestToken) setReconstructionBusy(false); }
  }

  const intro = introVisible ? <PixelPairIntro onComplete={finishIntro} /> : null;
  if (!token) return <><LoginScreen authTab={authTab} setAuthTab={setAuthTab} form={authForm} setForm={setAuthForm} onSubmit={submitEmailAuth} onGoogle={() => { window.location.href = `${API}/auth/google`; }} onMock={startMock} busy={busy} notice={notice} />{intro}</>;
  if (!workspace) return <><div className="loading-screen"><img className="loading-brand-mark" src="/brand/nexora-mark.png" alt="NEXORA" /><p>Preparing your knowledge workspace...</p></div>{intro}</>;

  const isMock = mode === 'mock';
  const projects = workspace.projects || [];
  const reports = workspace.reports || [];
  const risks = workspace.risks || [];
  const unreadCount = notifications.filter(n => !n.read).length;

  const navigation = [
    { label: 'Overview', icon: LayoutDashboard, group: 'Workspace' },
    { label: 'Projects', icon: FolderKanban, group: 'Workspace' },
    { label: 'AI Bug Scanner', icon: Bug, group: 'Workspace' },
    ...(!isMock ? [{ label: 'Repositories', icon: Github, group: 'Workspace' }] : []),
    { label: 'Pass-on reports', icon: FileCheck2, group: 'Workspace' },
    { label: 'Notifications', icon: Bell, group: 'Workspace' },
    { label: 'Project intelligence', icon: BookOpen, group: 'Intelligence' },
    { label: 'AI Assistant', icon: Bot, group: 'Intelligence' },
    { label: 'Knowledge radar', icon: Target, group: 'Intelligence' },
    { label: 'Settings', icon: Settings, group: 'Manage' }
  ];

  const filteredRepos = repositoryList.filter(repo =>
    `${repo.fullName} ${repo.description || ''} ${repo.language || ''}`.toLowerCase().includes(repoSearch.toLowerCase())
  );

  return (
    <>
      <div className="app-frame">
        {tourOpen && (
          <div className="tour-overlay">
            <section className="tour-card">
              <div className="eyebrow"><Sparkles size={14} /> QUICK START TOUR</div>
              <h2>Welcome to NEXORA.</h2>
              <p>Keep project knowledge from getting lost. Your quick start:</p>
              <div className="tour-steps">
                <div><span>01</span><b>Projects</b><small>Create a workspace.</small></div>
                <div><span>02</span><b>Repositories</b><small>Connect GitHub and generate pass-on reports.</small></div>
                <div><span>03</span><b>Intelligence</b><small>Add notes and reconstruct decisions and gaps.</small></div>
                <div><span>04</span><b>AI Assistant</b><small>Ask questions; history is saved.</small></div>
              </div>
              <button className="coral-button" onClick={closeTour}>Let’s get started <ArrowRight size={16} /></button>
              <button className="tour-skip" onClick={closeTour}>Skip tour</button>
            </section>
          </div>
        )}
        <div className="ambient-effects" aria-hidden="true">
          <div className="cosmic-dust">
            {Array.from({ length: 180 }, (_, i) => (
              <i key={i} style={{
                '--dust-x': `${(i * 37 + 7) % 100}%`,
                '--dust-y': `${(i * 61 + 13) % 100}%`,
                '--dust-size': `${1.4 + (i % 5) * 0.75}px`,
                '--dust-duration': `${5.5 + (i % 9) * 1.15}s`,
                '--dust-delay': `-${(i % 17) * 0.73}s`,
                '--dust-drift': `${(i % 2 ? 1 : -1) * (12 + (i % 7) * 5)}px`,
                '--dust-hue': i % 7
              }} />
            ))}
          </div>
          <span className="shooting-star star-a" /><span className="shooting-star star-b" /><span className="shooting-star star-c" />
          <span className="stardust-trail trail-one" /><span className="stardust-trail trail-two" /><span className="stardust-trail trail-three" /><span className="stardust-trail trail-four" /><span className="stardust-trail trail-five" />
        </div>
        {commandOpen && (
          <div className="command-overlay" onClick={() => setCommandOpen(false)}>
            <section className="command-palette" onClick={e => e.stopPropagation()}>
              <div className="command-search">
                <Search size={19} />
                <input autoFocus value={commandQuery} onChange={e => setCommandQuery(e.target.value)} placeholder="Search pages and actions…" />
                <kbd>ESC</kbd>
              </div>
              <div className="command-results">
                <div className="command-caption">NAVIGATION</div>
                {navigation.filter(item => item.label.toLowerCase().includes(commandQuery.toLowerCase())).map(item => (
                  <button key={item.label} onClick={() => { setPage(item.label); setMobileNav(false); setCommandOpen(false); }}>
                    <item.icon size={18} /><span>{item.label}</span><kbd>↵</kbd>
                  </button>
                ))}
                <div className="command-caption">QUICK ACTIONS</div>
                {[
                  { label: 'Refresh workspace', icon: RefreshCw, action: () => refresh() },
                  { label: 'Open AI Assistant page', icon: Bot, action: () => setPage('AI Assistant') },
                  { label: 'Toggle floating NEXORA AI', icon: Sparkles, action: () => setFloatingBotOpen(v => !v) },
                  { label: 'Toggle theme', icon: Sun, action: () => setTheme(t => (t === 'dark' ? 'light' : 'dark')) },
                  { label: 'Open Projects', icon: FolderKanban, action: () => setPage('Projects') },
                  { label: 'Open Repositories', icon: Github, action: () => setPage('Repositories') },
                  { label: 'Open Notifications', icon: Bell, action: () => setPage('Notifications') }
                ].filter(x => x.label.toLowerCase().includes(commandQuery.toLowerCase())).map(x => (
                  <button key={x.label} onClick={() => { x.action(); setCommandOpen(false); }}>
                    <x.icon size={18} /><span>{x.label}</span><kbd>↵</kbd>
                  </button>
                ))}
                {commandQuery.trim() && (
                  <>
                    <div className="command-caption">GLOBAL RESULTS</div>
                    {projects.filter(p => `${p.name} ${p.description || ''}`.toLowerCase().includes(commandQuery.toLowerCase())).map(p => (
                      <button key={p._id} onClick={() => { setPage('Projects'); setCommandOpen(false); }}>
                        <FolderKanban size={18} /><span><b>{p.name}</b><small>Project · {p.description || 'Workspace project'}</small></span><kbd>↵</kbd>
                      </button>
                    ))}
                    {reports.filter(r => `${r.title || ''} ${r.repoFullName || r.fullName || ''} ${r.summary || ''}`.toLowerCase().includes(commandQuery.toLowerCase())).map(r => (
                      <button key={r._id} onClick={() => { openReport(r); setCommandOpen(false); }}>
                        <FileCheck2 size={18} /><span><b>{r.title || r.repoFullName || 'Pass-on report'}</b><small>Saved report</small></span><kbd>↵</kbd>
                      </button>
                    ))}
                    {sources.filter(src => `${src.name || ''} ${src.summary || ''} ${src.type || ''}`.toLowerCase().includes(commandQuery.toLowerCase())).map(src => (
                      <button key={src._id} onClick={() => { setPage('Project intelligence'); setCommandOpen(false); }}>
                        <BookOpen size={18} /><span><b>{src.name}</b><small>Knowledge source</small></span><kbd>↵</kbd>
                      </button>
                    ))}
                    {repositoryList.filter(repo => `${repo.fullName} ${repo.description || ''} ${repo.language || ''}`.toLowerCase().includes(commandQuery.toLowerCase())).slice(0, 5).map(repo => (
                      <button key={repo.fullName} onClick={() => { setPage('Repositories'); setRepoSearch(commandQuery); setCommandOpen(false); }}>
                        <Github size={18} /><span><b>{repo.fullName}</b><small>GitHub repository</small></span><kbd>↵</kbd>
                      </button>
                    ))}
                    {notifications.filter(n => `${n.title || ''} ${n.message || ''}`.toLowerCase().includes(commandQuery.toLowerCase())).map(n => (
                      <button key={n._id} onClick={() => { setPage('Notifications'); setCommandOpen(false); }}>
                        <Bell size={18} /><span><b>{n.title}</b><small>Notification</small></span><kbd>↵</kbd>
                      </button>
                    ))}
                  </>
                )}
              </div>
              <footer><span>Ctrl/⌘ K</span><span>Enter Select</span><span>Esc Close</span></footer>
            </section>
          </div>
        )}
        <aside className={`sidebar ${mobileNav ? 'sidebar-open' : ''}`}>
          <div className="brand-row">
            <div className="sidebar-brand-lockup"><img src="/brand/nexora-mark.png" alt="" /><strong>NEXORA</strong></div>
            <button className="icon-button sidebar-close" onClick={() => setMobileNav(false)}><X size={18} /></button>
          </div>
          <div className="workspace-tag">
            <span className="workspace-avatar">{(user?.name || 'N').slice(0, 1).toUpperCase()}</span>
            <div><b>{isMock ? 'Demo workspace' : user?.name}</b><small>{isMock ? 'Mock database' : 'Private account space'}</small></div>
          </div>
          {['Workspace', 'Intelligence', 'Manage'].map(group => (
            <div className="nav-group" key={group}>
              <div className="nav-caption">{group}</div>
              {navigation.filter(item => item.group === group).map(item => (
                <button className={`nav-link ${page === item.label ? 'active' : ''}`} key={item.label} onClick={() => { setPage(item.label); setMobileNav(false); }}>
                  <item.icon size={19} /><span>{item.label}</span>
                  {item.label === 'Notifications' && unreadCount > 0 && <i className="nav-number">{unreadCount}</i>}
                  {item.label === 'Pass-on reports' && reports.length > 0 && <i className="nav-number">{reports.length}</i>}
                </button>
              ))}
            </div>
          ))}
          <div className="sidebar-bottom">
            <div className="account-strip">
              <div className="account-avatar">{(user?.name || 'N').slice(0, 1).toUpperCase()}</div>
              <div className="account-copy"><b>{user?.name || 'NEXORA User'}</b><small>{isMock ? 'Demo session' : user?.email}</small></div>
              <span className="account-scope-dot" title="Account-scoped workspace" />
            </div>
          </div>
        </aside>
        <main className="main-area">
          <header className="topbar">
            <button className="icon-button mobile-trigger" onClick={() => setMobileNav(true)}><Menu /></button>
            <div className="breadcrumbs"><span>Workspace</span><ChevronRight size={15} /><b>{page}</b></div>
            <div className="topbar-right">
              <span className={`mode-pill ${isMock ? 'mock-pill' : ''}`}><i />{isMock ? 'MOCK DATABASE' : 'PRIVATE WORKSPACE'}</span>
              <button className="icon-button refresh-button" onClick={refresh} title="Refresh workspace"><RefreshCw size={17} /></button>
              <div className={`nexora-float-bot ${floatingBotOpen ? 'bot-open' : ''}`}>
                <button className="nexora-bot-orb" aria-label="Open NEXORA AI bot" aria-expanded={floatingBotOpen} onClick={() => setFloatingBotOpen(v => !v)}>
                  <span className="bot-orb-glow" /><Bot size={23} /><i />
                </button>
                {floatingBotOpen && (
                  <section className="nexora-bot-panel">
                    <header>
                      <div className="bot-avatar"><Bot size={18} /></div>
                      <div><b>NEXORA AI</b><small><i /> Online · Evidence assistant</small></div>
                      <button className="icon-button" onClick={() => setFloatingBotOpen(false)} aria-label="Close AI bot"><X size={17} /></button>
                    </header>
                    <div className="bot-mini-messages">
                      {floatingBotChat.map((msg, i) => <div className={`bot-mini-message ${msg.role}`} key={i}>{msg.text}</div>)}
                      {floatingBotBusy && <div className="bot-mini-message assistant bot-typing"><i /><i /><i /></div>}
                    </div>
                    <form onSubmit={submitFloatingBot}>
                      <input value={floatingBotInput} onChange={e => setFloatingBotInput(e.target.value)} placeholder="Ask anything…" />
                      <button type="button" className={`bot-voice-btn ${voiceListening ? 'listening' : ''}`} onClick={startFloatingBotVoice} title="Voice input" aria-label="Voice input">🎤</button>
                      <button disabled={!floatingBotInput.trim() || floatingBotBusy} aria-label="Send message"><Send size={17} /></button>
                    </form>
                  </section>
                )}
              </div>
              <div className="profile-menu-wrap" ref={profileMenuRef}>
                <button className="profile-trigger" aria-label="Open profile menu" aria-expanded={profileOpen} onClick={() => setProfileOpen(open => !open)}>
                  <span className="top-user">{(user?.name || 'N').slice(0, 1).toUpperCase()}</span><ChevronDown size={15} />
                </button>
                {profileOpen && (
                  <div className="profile-menu" role="menu">
                    <div className="profile-menu-identity">
                      <b>{user?.name || 'NEXORA User'}</b><small>{user?.email || 'Demo workspace'}</small>
                      <span>{isMock ? 'Mock database' : 'Private account'}</span>
                    </div>
                    <div className="profile-menu-divider" />
                    <div className="profile-menu-label">Appearance</div>
                    <div className="theme-options">
                      <button className={theme === 'dark' ? 'theme-option selected' : 'theme-option'} onClick={() => setTheme('dark')}><Moon size={15} /> Dark</button>
                      <button className={theme === 'light' ? 'theme-option selected' : 'theme-option'} onClick={() => setTheme('light')}><Sun size={15} /> Light</button>
                    </div>
                    <div className="profile-menu-divider" />
                    <button className="profile-logout" role="menuitem" onClick={signOut}><LogOut size={16} /> Log out</button>
                  </div>
                )}
              </div>
            </div>
          </header>
          <div className="page-container">
            {page === 'Notifications' && (
              <NotificationsPage
                notifications={notifications} requests={handoverRequests} userId={user?.id}
                form={handoverForm} setForm={setHandoverForm} onSend={sendHandoverRequest}
                onRead={markNotificationRead} onReadAll={markAllNotificationsRead}
                onRespond={respondHandover} onComplete={completeHandover} busy={busy} isMock={isMock}
                soundEnabled={notificationSound}
                onSoundToggle={() => {
                  const next = !notificationSound;
                  setNotificationSound(next);
                  writeStorage('nexora_notification_sound', next ? 'on' : 'off');
                }}
              />
            )}
            {page === 'Overview' && <OverviewPage user={user} isMock={isMock} projects={projects} reports={reports} risks={risks} onPage={setPage} githubStatus={githubStatus} />}
            {page === 'Projects' && <ProjectsPage projects={projects} onCreate={createProject} onUpdate={updateProject} onDelete={deleteProject} form={projectForm} setForm={setProjectForm} busy={busy} />}
            {page === 'AI Bug Scanner' && (
              <AIBugScannerPage
                onScan={async (code, fileName) => {
                  const requestToken = token;
                  const prompt = `Act as a senior software security engineer and bug hunter. Scan this code for bugs, security vulnerabilities, logic errors, performance issues, and risky patterns. Do not invent findings. For each finding provide severity, title, evidence, explanation, and recommended fix. End with overall verdict. File: ${fileName || 'pasted code'}\n\nCODE:\n${code}`;
                  const result = await api('/ai/ask', { method: 'POST', body: JSON.stringify({ question: prompt, scanMode: 'code_audit' }) }, requestToken);
                  if (readStorage('nexora_token', '') !== requestToken) return '';
                  return result.answer || 'No scan result returned.';
                }}
              />
            )}
            {page === 'Repositories' && !isMock && (
              <RepositoriesPage
                connected={githubStatus.connected} login={githubStatus.login} repos={repositoryList}
                filtered={filteredRepos} search={repoSearch} setSearch={setRepoSearch}
                onConnect={startGithubConnect} onLoad={loadRepositories} onReport={generateReport}
                onBulkReport={bulkGenerateReports} selection={managedRepoSelection}
                setSelection={setManagedRepoSelection} transferRequests={handoverRequests}
                busy={busy} notice={notice} apiRequest={api} sessionToken={token}
              />
            )}
            {page === 'Pass-on reports' && <ReportsPage reports={reports} selected={selectedReport} onOpen={openReport} onClear={() => setSelectedReport(null)} onApprove={approveReport} />}
            {page === 'AI Assistant' && <AssistantPage chat={chat} question={question} setQuestion={setQuestion} onSubmit={submitQuestion} isMock={isMock} configured={workspace.ai?.configured} chatTyping={chatTyping} voiceListening={voiceListening} onVoice={startVoiceInput} />}
            {page === 'Project intelligence' && <MemoryPage sources={sources} projects={projects} reports={reports} form={sourceForm} setForm={setSourceForm} onAdd={addSource} busy={busy} isMock={isMock} analysis={analysisResult} analysisBusy={analysisBusy} onAnalyze={analyzeProject} reconstruction={reconstruction} reconstructionBusy={reconstructionBusy} onReconstruct={reconstructProject} />}
            {page === 'Knowledge radar' && (
              <RadarPage
                risks={risks} projects={projects}
                onScan={async () => {
                  try {
                    const r = await api('/risks/scan', { method: 'POST', body: '{}' });
                    await refresh();
                    setNotice(`Scan complete. ${r.created} new signal(s) found.`);
                  } catch (e) { setNotice(e.message); }
                }}
              />
            )}
            {page === 'Settings' && (
              <SettingsPage
                user={user} isMock={isMock} githubStatus={githubStatus} ai={workspace.ai} storage={workspace.storage}
                onConnect={startGithubConnect}
                onDisconnect={async () => {
                  try {
                    await api('/github/disconnect', { method: 'POST', body: '{}' });
                    setGithubStatus({ connected: false, login: null });
                    setRepositoryList([]); setManagedRepoSelection([]);
                    setNotice('GitHub disconnected.');
                  } catch (e) { setNotice(e.message); }
                }}
              />
            )}
          </div>
        </main>
        {notice && <div className="toast"><span className="toast-mark"><Check size={14} /></span>{notice}<button onClick={() => setNotice('')}><X size={15} /></button></div>}
      </div>
      {intro}
    </>
  );
}

function PixelPairIntro({ onComplete }) {
  const [leaving, setLeaving] = useState(false);
  useEffect(() => {
    const reducedMotion = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)').matches : false;
    const leaveTimer = window.setTimeout(() => setLeaving(true), reducedMotion ? 450 : 5000);
    const completeTimer = window.setTimeout(onComplete, reducedMotion ? 900 : 5750);
    return () => { window.clearTimeout(leaveTimer); window.clearTimeout(completeTimer); };
  }, [onComplete]);

  const ribbonText = 'DESIGN  —  DEVELOP  —  DEPLOY  —  ';
  const renderLetters = (word, className = '') => word.split('').map((letter, index) => (
    <span className="pixel-intro-letter" style={{ '--letter-index': index }} key={`${className}-${index}`}>{letter}</span>
  ));
  const ribbon = (className, key) => (
    <div className={`pixel-ribbon ${className}`} aria-hidden="true" key={key}>
      <div className="pixel-ribbon-track">{Array.from({ length: 5 }, (_, i) => <span key={i}>{ribbonText}</span>)}</div>
    </div>
  );

  return (
    <div className={`pixel-intro ${leaving ? 'pixel-intro-leaving' : ''}`} role="status" aria-label="Pixel Pair">
      <div className="pixel-intro-frame">
        <header className="pixel-intro-topline">
          <div className="pixel-intro-brand"><img src="/brand/nexora-mark.png" alt="" /><strong>NEXORA</strong></div>
          <span className="pixel-intro-divider" aria-hidden="true" />
          <span className="pixel-intro-topnote">INDEPENDENT BUILDERS <i /> CREATIVE TECHNOLOGY</span>
          <span className="pixel-intro-index">EST. 2026&nbsp; / &nbsp;INDIA</span>
          <button className="pixel-intro-skip" type="button" onClick={() => { setLeaving(true); window.setTimeout(onComplete, 420); }}>SKIP INTRO <ArrowRight size={14} /></button>
        </header>
        {ribbon('pixel-ribbon-top', 'top')}
        {ribbon('pixel-ribbon-upper', 'upper')}
        {ribbon('pixel-ribbon-middle', 'middle')}
        {ribbon('pixel-ribbon-gold', 'gold')}
        <main className="pixel-intro-center">
          <p className="pixel-intro-eyebrow"><span /> TWO MINDS. ONE CREATIVE ENGINE.</p>
          <h1 className="pixel-intro-wordmark" aria-label="Pixel Pair">
            <span className="pixel-intro-word pixel-word-pixel">{renderLetters('PIXEL', 'pixel')}</span>
            <span className="pixel-intro-word pixel-word-pair">{renderLetters('PAIR', 'pair')}<span className="pixel-intro-period">.</span></span>
          </h1>
          <p className="pixel-intro-tagline">IDEAS IN MOTION. BUILT TO BE REAL.</p>
        </main>
        <div className="pixel-intro-orbit pixel-intro-orbit-one" aria-hidden="true" />
        <div className="pixel-intro-orbit pixel-intro-orbit-two" aria-hidden="true" />
        <div className="pixel-intro-cross pixel-intro-cross-left" aria-hidden="true">+</div>
        <div className="pixel-intro-cross pixel-intro-cross-right" aria-hidden="true">+</div>
        <section className="pixel-intro-phases" aria-label="Design, develop, deploy">
          <div className="pixel-phase pixel-phase-design"><Lightbulb aria-hidden="true" /><span className="pixel-phase-divider" /><strong>DESIGN</strong></div>
          <div className="pixel-phase pixel-phase-develop"><Code2 aria-hidden="true" /><span className="pixel-phase-divider" /><strong>DEVELOP</strong></div>
          <div className="pixel-phase pixel-phase-deploy"><Rocket aria-hidden="true" /><span className="pixel-phase-divider" /><strong>DEPLOY</strong></div>
        </section>
        <footer className="pixel-intro-footer"><span>CREATIVE DEVELOPMENT STUDIO</span><span className="pixel-intro-slashes" aria-hidden="true">///</span><span>01 — 01</span></footer>
        <div className="pixel-intro-progress"><span /></div>
      </div>
    </div>
  );
}

function LoginScreen({ authTab, setAuthTab, form, setForm, onSubmit, onGoogle, busy, notice }) {
  const [showPassword, setShowPassword] = useState(false);
  return (
    <main className="login-screen login-experience reference-login">
      <header className="login-topbar">
        <a className="login-top-brand" href="#top" aria-label="NEXORA home">
          <img src="/brand/nexora-mark.png" alt="" />
          <img className="login-top-wordmark" src="/brand/nexora-wordmark.png" alt="NEXORA" />
        </a>
        <button type="button" className="login-signup-link" onClick={() => setAuthTab('register')}><Sparkles size={15} /> Sign Up</button>
      </header>
      <div className="login-landscape" aria-hidden="true">
        <div className="landscape-moon" /><div className="landscape-ruins ruins-left" /><div className="landscape-ruins ruins-right" />
        <div className="graveyard-silhouettes"><i /><i /><i /><i /><i /><i /><i /></div>
        <div className="landscape-ground" /><div className="landscape-orbit orbit-one" /><div className="landscape-orbit orbit-two" />
        <span className="landscape-star star-one" /><span className="landscape-star star-two" /><span className="landscape-star star-three" />
      </div>
      <section className="login-showcase" id="explore">
        <h1>NEX<span>O</span>RA</h1>
        <h2>Where <em>Ideas Evolve</em></h2>
        <div className="showcase-rule" />
        <p className="showcase-lead">Discover. Revive. Create.</p>
        <p className="showcase-description">Your Projects. Reimagined.</p>
        <div className="showcase-rule short" />
        <ul className="showcase-points">
          <li><Code2 /><span>Explore Lost Projects</span></li>
          <li><RefreshCw /><span>Bring Ideas Back to Life</span></li>
          <li><Rocket /><span>Build What's Next</span></li>
        </ul>
      </section>
      <section className="login-panel-wrap" id="login" aria-label={authTab === 'register' ? 'Create account' : 'Sign in'}>
        <div className="login-card">
          <div className="login-card-mark"><img src="/brand/nexora-mark.png" alt="NEXORA logo" /><span className="mark-orbit orbit-a" /><span className="mark-orbit orbit-b" /></div>
          <div className="login-intro">
            <h2>{authTab === 'register' ? <>Join NEXORA, <em>Creator</em></> : <>Welcome Back, <em>Creator</em></>}</h2>
            <p>{authTab === 'register' ? 'Create your account to continue' : 'Enter your credentials to continue'}</p>
          </div>
          {authTab === 'login' && (
            <div className="demo-credentials">
              <div className="demo-credentials-title">🧪 TEST ACCOUNT</div>
              <div><span>Email</span><code>testcase9307@gmail.com</code></div>
              <div><span>Password</span><code>12345678</code></div>
              <button type="button" onClick={() => setForm({ ...form, email: 'testcase9307@gmail.com', password: '12345678' })}>Use test account ↗</button>
            </div>
          )}
          <form className="auth-form" onSubmit={onSubmit}>
            {authTab === 'register' && <label className="reference-name-field"><input required autoComplete="name" value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} placeholder="Enter your full name" /></label>}
            <label className="reference-field"><span className="auth-input-wrap"><Mail size={21} /><input type="email" autoComplete="email" required value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} placeholder="Enter your email address" /></span></label>
            <label className="reference-field"><span className="auth-input-wrap"><LockKeyhole size={21} /><input type={showPassword ? 'text' : 'password'} minLength="8" autoComplete={authTab === 'register' ? 'new-password' : 'current-password'} required value={form.password} onChange={e => setForm({ ...form, password: e.target.value })} placeholder="Enter your password" /><button type="button" className="password-visibility" onClick={() => setShowPassword(value => !value)} aria-label={showPassword ? 'Hide password' : 'Show password'}>{showPassword ? <EyeOff size={19} /> : <Eye size={19} />}</button></span></label>
            <button className="coral-button full login-submit" disabled={busy}>{busy ? 'Please wait...' : authTab === 'register' ? 'CREATE ACCOUNT' : 'ENTER NEXORA'}<ArrowUpRight size={20} /></button>
          </form>
          <div className="login-social-divider"><span />OR<span /></div>
          <div className="reference-socials"><button type="button" onClick={onGoogle} aria-label="Continue with Google"><GoogleMark /></button></div>
          {notice && <div className="login-alert"><AlertTriangle size={15} />{notice}</div>}
          {authTab === 'register'
            ? <button type="button" className="reference-back-login" onClick={() => setAuthTab('login')}>Already have an account? Sign in</button>
            : <button type="button" className="reference-back-login" onClick={() => setAuthTab('register')}>Don’t have an account? <strong>Create Account / Sign Up</strong></button>}
        </div>
      </section>
      <aside className="login-insights" aria-label="NEXORA project highlights">
        <article className="insight-card insight-code"><div className="insight-code-top"><span /><small>⌘ ⋮ ×</small></div><code><b>&gt;</b> revive_project()<br /><b>&gt;</b> success!<br /><span>A new chapter begins...</span></code></article>
        <article className="insight-card insight-community"><div className="insight-icon"><Users size={26} /></div><div><p>Join a thriving<br />community of developers</p></div><span className="community-nodes"><i /><i /><i /><i /><b>+1k</b></span></article>
        <article className="insight-card insight-project"><div className="insight-icon"><FolderKanban size={25} /></div><div><p>Turn forgotten projects<br />into something greater.</p></div><div className="project-art" /></article>
      </aside>
      <footer className="login-bottomline">
        <div><span className="bottom-live-dot" /><b>NEXORA</b><span className="bottom-version">v1.0</span><i />Open Source<i />Built for Dreamers</div>
        <div className="bottom-socials"><a href="https://github.com/NEXORA-PixelPair/NEXORA" target="_blank" rel="noreferrer" aria-label="GitHub"><Github /></a><span aria-label="LinkedIn">in</span><span aria-label="X">𝕏</span></div>
      </footer>
    </main>
  );
}

function GoogleMark() {
  return <svg viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" transform="scale(.83) translate(5 5)" /><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.91c-.58 2.96-2.26 5.47-4.74 7.16l7.65 5.94c4.46-4.12 7.16-10.2 7.16-17.57z" transform="scale(.83) translate(5 5)" /><path fill="#FBBC05" d="M10.53 28.59a14.4 14.4 0 0 1-.76-4.59c0-1.59.27-3.13.76-4.59l-7.98-6.19A23.9 23.9 0 0 0 0 24c0 3.89.94 7.57 2.56 10.78l7.97-6.19z" transform="scale(.83) translate(5 5)" /><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.9-5.88l-7.65-5.94c-2.13 1.43-4.86 2.28-8.25 2.28-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" transform="scale(.83) translate(5 5)" /></svg>;
}
function PageHeading({ kicker, title, description, action }) { return <div className="page-heading"><div><div className="eyebrow">{kicker}</div><h1>{title}</h1><p>{description}</p></div>{action}</div>; }
function StatCard({ icon: Icon, label, value, detail, accent = false }) { return <div className={`stat-card ${accent ? 'accent-card' : ''}`}><div className="stat-icon"><Icon size={20} /></div><span>{label}</span><strong>{value}</strong><small>{detail}</small><div className={`stat-art stat-art-${accent ? 'signals' : label === 'PROJECTS' ? 'projects' : 'reports'}`} aria-hidden="true">{label === 'PROJECTS' ? <svg viewBox="0 0 120 100"><path d="M60 50 30 32 30 68 60 86 90 68 90 32Z M60 50 60 14 90 32 M60 50 30 32 60 14 M60 50 90 32 M60 50 60 86" /><g><circle cx="60" cy="14" r="5"/><circle cx="30" cy="32" r="5"/><circle cx="90" cy="32" r="5"/><circle cx="30" cy="68" r="5"/><circle cx="90" cy="68" r="5"/><circle cx="60" cy="86" r="5"/><circle cx="60" cy="50" r="9"/></g></svg> : label === 'PASS-ON REPORTS' ? <svg viewBox="0 0 120 100"><path d="M22 25h42l13 13v43H22z M35 15h42l13 13v43H35z M48 6h42l13 13v43H48z" /><path d="M58 31h25M58 40h28M45 48h27M45 57h27" /></svg> : <svg viewBox="0 0 150 80"><path d="M3 42h25l10-5 10 8 11-34 12 60 12-48 12 32 10-13h42" /></svg>}</div></div>; }
function EmptyState({ icon: Icon = CircleHelp, title, description, action }) { return <div className="empty-state"><div className="empty-icon"><Icon size={24} /></div><h3>{title}</h3><p>{description}</p>{action}</div>; }

function NotificationsPage({ notifications, requests, userId, form, setForm, onSend, onRead, onReadAll, onRespond, onComplete, busy, isMock, soundEnabled, onSoundToggle }) {
  const unread = notifications.filter(n => !n.read).length;
  const recent = notifications.slice(0, 5);
  const activityIcon = type => type === 'risk' || type === 'risk_scan' ? <AlertTriangle size={17} /> : type === 'analysis' || type === 'ai_analysis' ? <Sparkles size={17} /> : type === 'report' || type === 'pass_on_report' ? <FileText size={17} /> : type === 'project' || type === 'project_created' || type === 'project_updated' ? <FolderKanban size={17} /> : <Activity size={17} />;
  return (
    <>
      <PageHeading kicker="LIVE WORKSPACE UPDATES" title="Notifications & handovers." description="Request a repository handover, respond to requests, and keep a history of important project updates." action={<div className="notification-actions"><button className="outline-button sound-toggle" onClick={onSoundToggle}>{soundEnabled ? '🔔 Sound on' : '🔕 Sound off'}</button>{unread > 0 && <button className="outline-button" onClick={onReadAll}>Mark all read</button>}</div>} />
      <section className="activity-panel">
        <div className="activity-panel-head"><div><span className="eyebrow">PROJECT ACTIVITY</span><h2>What’s happening</h2><p>Important updates from your NEXORA workspace.</p></div><div className="activity-count"><b>{unread}</b><span>unread</span></div></div>
        <div className="activity-stats"><div><span>All updates</span><b>{notifications.length}</b></div><div><span>Unread</span><b>{unread}</b></div><div><span>Handover requests</span><b>{requests.length}</b></div></div>
        {recent.length ? (
          <div className="activity-feed">
            {recent.map(n => (
              <article key={n._id} className={`activity-item ${n.read ? 'activity-read' : 'activity-unread'}`}>
                <div className="activity-icon">{activityIcon(n.type)}</div>
                <div className="activity-content">
                  <div className="activity-title-row"><b>{n.title}</b><span className="evidence-tag">{n.status || n.type || 'update'}</span></div>
                  <p>{n.message}</p><small>{new Date(n.createdAt).toLocaleString()}</small>
                  {!n.read && <button className="outline-button activity-read-button" onClick={() => onRead(n._id)}>Mark read</button>}
                </div>
              </article>
            ))}
          </div>
        ) : <div className="activity-empty"><Activity size={24} /><b>No activity yet</b><p>Project changes, AI analysis, risk scans and reports will appear here.</p></div>}
      </section>
      {!isMock && (
        <form onSubmit={onSend} className="memory-form" style={{ marginBottom: 24 }}>
          <div className="eyebrow">CREATE HANDOVER REQUEST</div><h2>Pass knowledge to a teammate.</h2>
          <label>Recipient account email<input required type="email" value={form.recipientEmail} onChange={e => setForm({ ...form, recipientEmail: e.target.value })} placeholder="teammate@example.com" /></label>
          <label>Repository<input required value={form.repoFullName} onChange={e => setForm({ ...form, repoFullName: e.target.value })} placeholder="owner/repository" /></label>
          <label>Message (optional)<textarea rows="3" value={form.message} onChange={e => setForm({ ...form, message: e.target.value })} placeholder="What context should they know?" /></label>
          <button className="coral-button" disabled={busy}>Send request <ArrowRight size={16} /></button>
          <p className="form-note">Recipient must have a NEXORA account with this email.</p>
        </form>
      )}
      <section className="settings-card" style={{ display: 'block', marginBottom: 24 }}>
        <div className="eyebrow">HANDOVER REQUESTS</div><h2 style={{ marginTop: 8 }}>Your requests</h2>
        {requests.length ? requests.map(req => (
          <article key={req._id} className="reconstruction-item" style={{ borderBottom: '1px solid var(--border)', padding: '16px 0' }}>
            <div style={{ display: 'flex', gap: 10, alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap' }}><b>{req.repoFullName}</b><span className="evidence-tag">{req.status}</span></div>
            <p>{req.requesterId === userId ? `Sent to ${req.recipientEmail}` : `From ${req.requesterEmail || 'teammate'}`}</p>
            {req.message && <p>{req.message}</p>}
            <small>{new Date(req.createdAt).toLocaleString()}</small>
            {req.status === 'pending' && req.recipientId === userId && <div style={{ display: 'flex', gap: 8, marginTop: 10 }}><button className="coral-button" onClick={() => onRespond(req._id, 'accepted')}>Accept</button><button className="outline-button" onClick={() => onRespond(req._id, 'rejected')}>Reject</button></div>}
            {req.status === 'accepted' && <button className="outline-button" style={{ marginTop: 10 }} onClick={() => onComplete(req._id)}>Mark completed</button>}
          </article>
        )) : <p className="form-note">No handover requests yet.</p>}
      </section>
      <section className="settings-card" style={{ display: 'block' }}>
        <div className="eyebrow">NOTIFICATION HISTORY · {unread} UNREAD</div><h2 style={{ marginTop: 8 }}>Recent updates</h2>
        {notifications.length ? notifications.map(n => (
          <article key={n._id} className="reconstruction-item" style={{ borderBottom: '1px solid var(--border)', padding: '14px 0', opacity: n.read ? 0.72 : 1 }}>
            <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}><span className="live-dot" style={{ opacity: n.read ? 0.25 : 1 }} /><b>{n.title}</b><span className="evidence-tag">{n.status || n.type}</span></div>
            <p>{n.message}</p><small>{new Date(n.createdAt).toLocaleString()}</small>
            {!n.read && <button className="outline-button" style={{ marginTop: 8 }} onClick={() => onRead(n._id)}>Mark read</button>}
          </article>
        )) : <p className="form-note">No notifications yet. Updates will appear here.</p>}
      </section>
    </>
  );
}

function AIBugScannerPage({ onScan }) {
  const [code, setCode] = useState(''); const [fileName, setFileName] = useState(''); const [result, setResult] = useState('');
  const [busy, setBusy] = useState(false); const [error, setError] = useState(''); const [checks, setChecks] = useState([]);
  const patterns = [
    { name: 'Hard-coded secret / API key', severity: 'critical', regex: /(api[_-]?key|secret|token|password)\s*[:=]\s*['"][^'"]{8,}['"]/i },
    { name: 'Dangerous eval()', severity: 'high', regex: /\beval\s*\(/ },
    { name: 'Unsafe innerHTML', severity: 'high', regex: /\.innerHTML\s*=/ },
    { name: 'Debug logging', severity: 'low', regex: /\b(console\.(log|debug)|debugger)\b/ },
    { name: 'TODO / FIXME', severity: 'low', regex: /\b(TODO|FIXME|XXX)\b/ }
  ];
  async function loadFile(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 500000) { setError('File is too large (max 500 KB).'); e.target.value = ''; return; }
    try { setCode(await file.text()); setFileName(file.name); setResult(''); setError(''); }
    catch { setError('Could not read file.'); }
    finally { e.target.value = ''; }
  }
  async function scan() {
    if (!code.trim()) { setError('Paste code or upload a file first.'); return; }
    setBusy(true); setError(''); setResult('');
    setChecks(patterns.filter(p => p.regex.test(code)).map(p => ({ name: p.name, severity: p.severity })));
    try {
      const answer = await onScan(code.slice(0, 45000), fileName);
      setResult(answer);
      if (!answer) setError('Scan cancelled or no AI response.');
    } catch (e) { setError(e.message || 'AI scan failed.'); } finally { setBusy(false); }
  }
  return (
    <>
      <PageHeading kicker="PREMIUM CODE INTELLIGENCE" title="AI Bug Scanner" description="Scan pasted code or files for bugs, security risks, and suspicious patterns. AI review plus quick heuristic checks." action={<span className="bug-scanner-badge"><ShieldCheck size={16} /> SECURITY SCAN</span>} />
      <div className="bug-scanner-layout">
        <section className="bug-scanner-input card">
          <div className="bug-scanner-input-head">
            <div><h3>Source code</h3><p>Paste a snippet or upload a source file.</p></div>
            <label className="bug-upload-button">Upload file<input type="file" accept=".js,.jsx,.ts,.tsx,.py,.java,.c,.cpp,.cs,.go,.php,.rb,.html,.css,.json,.sql,.sh,.txt" onChange={loadFile} /></label>
          </div>
          {fileName && <div className="bug-file-chip"><FileText size={15} />{fileName}<button onClick={() => { setFileName(''); setCode(''); }}>Remove</button></div>}
          <textarea className="bug-code-input" value={code} onChange={e => { setCode(e.target.value); setResult(''); }} placeholder="Paste your code here…" spellCheck={false} />
          <div className="bug-scanner-actions">
            <span>{code.length.toLocaleString()} characters · max 45,000 sent to AI</span>
            <button className="coral-button" onClick={scan} disabled={busy || !code.trim()}>{busy ? <><RefreshCw size={16} className="spin" /> Scanning…</> : <><Bug size={17} /> Run AI scan</>}</button>
          </div>
          {error && <div className="bug-scan-error"><AlertTriangle size={15} />{error}</div>}
        </section>
        <aside className="bug-scanner-side">
          <article className="bug-scan-stat"><span className="bug-stat-icon"><ShieldCheck size={19} /></span><b>AI-powered review</b><p>Checks code for security, logic, reliability, and performance concerns.</p></article>
          <article className="bug-scan-stat">
            <span className="bug-stat-icon"><Activity size={19} /></span><b>Quick pattern checks</b><p>Local checks flag common risky patterns before AI analysis.</p>
            {checks.length > 0 && <div className="bug-quick-findings">{checks.map((item, i) => <div key={i}><span className={`bug-severity ${item.severity}`}>{item.severity}</span>{item.name}</div>)}</div>}
          </article>
          <article className="bug-scan-stat"><span className="bug-stat-icon"><LockKeyhole size={19} /></span><b>Private scan</b><p>Scan results stay in this view. Review AI findings before changing code.</p></article>
        </aside>
      </div>
      {result && (
        <section className="bug-scan-results">
          <div className="bug-results-heading"><div><div className="eyebrow">SCAN COMPLETE</div><h2>Analysis report</h2></div><button className="outline-button" onClick={() => { setResult(''); setChecks([]); }}>Clear results</button></div>
          <div className="bug-ai-report"><div className="bug-report-top"><span><Sparkles size={16} /> NEXORA AI analysis</span><small>{new Date().toLocaleString()}</small></div><div className="bug-report-text">{result}</div></div>
        </section>
      )}
    </>
  );
}

function OverviewPage({ user, isMock, projects, reports, risks, onPage, githubStatus }) {
  return (
    <>
      <section className="welcome-block">
        <div className="eyebrow"><span className="live-dot" /> YOUR KNOWLEDGE, IN ONE PLACE</div>
        <h1>{isMock ? 'Explore the workspace.' : `Good to have you back, ${user?.name?.split(' ')[0] || 'there'}.`}</h1>
        <p>Start with one project. NEXORA will help preserve the context that keeps it moving.</p>
      </section>
      <section className="overview-feature-grid">
      <section className="overview-banner">
        <div className="banner-glitter-field" aria-hidden="true">{Array.from({ length: 34 }, (_, i) => <i key={i} />)}</div>
        <div className="banner-copy">
          <span className="banner-kicker">THE INTELLIGENCE THAT REMAINS</span>
          <h2>When people move on,<br /><em>knowledge moves forward.</em></h2>
          <p>Turn repository activity and scattered project context into an actionable pass-on report.</p>
          <button className="coral-button" onClick={() => onPage(isMock ? 'Projects' : 'Repositories')}>{isMock ? 'Explore sample projects' : 'Explore repositories'}<ArrowRight size={17} /></button>
        </div>
        <div className="banner-graphic">
          <div className="graphic-ring ring-1" /><div className="graphic-ring ring-2" />
          <div className="graphic-core crystal-core" aria-hidden="true">
            <svg className="crystal-svg" viewBox="0 0 180 220" role="img" aria-label="Glowing knowledge crystal">
              <defs>
                <linearGradient id="crystalLeft" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#d8fff0"/><stop offset="1" stopColor="#22c98d"/></linearGradient>
                <linearGradient id="crystalRight" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#9dffda"/><stop offset="1" stopColor="#07865f"/></linearGradient>
                <filter id="crystalGlow"><feGaussianBlur stdDeviation="7" result="blur"/><feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
              </defs>
              <path d="M90 8 151 76 91 210 29 76Z" fill="url(#crystalLeft)" opacity=".92" filter="url(#crystalGlow)"/>
              <path d="M90 8 90 210 29 76Z" fill="#baffdf" opacity=".34"/>
              <path d="M90 8 151 76 90 103Z" fill="#e0fff1" opacity=".68"/>
              <path d="M90 103 151 76 91 210Z" fill="url(#crystalRight)" opacity=".9"/>
              <path d="M90 8 29 76 90 103 151 76Z" fill="none" stroke="#d9fff0" strokeWidth="1.5" opacity=".8"/>
              <path d="M29 76 90 103 151 76M90 103V210" fill="none" stroke="#e0fff1" strokeWidth="1.2" opacity=".7"/>
            </svg>
          </div>
          <div className="crystal-particles" aria-hidden="true"><i/><i/><i/><i/><i/><i/><i/><i/><i/></div>
          <div className="graphic-chip chip-1"><Code2 /></div><div className="graphic-chip chip-2"><Users /></div><div className="graphic-chip chip-3"><FileText /></div>
        </div>
      </section>
      <aside className="knowledge-radar-card" aria-label="Interactive knowledge radar">
        <div className="radar-heading"><span>KNOWLEDGE RADAR</span><i>LIVE</i></div>
        <div className="radar-scope">
          <div className="radar-sweep" />
          <span className="radar-crosshair" />
          <svg className="radar-constellation" viewBox="0 0 200 200" aria-hidden="true">
            <path className="constellation-line line-a" d="M54 53 L145 70 L124 151 L38 135 Z" />
            <path className="constellation-line line-b" d="M54 53 L105 32 L145 70" />
            <path className="constellation-line line-c" d="M38 135 L105 32 L124 151" />
          </svg>
          {[
            {id:'auth',cls:'point-a',title:'Auth Service Handover',category:'Repository',summary:'Authentication flow and ownership context.',status:'High Priority',target:'Repositories'},
            {id:'bugs',cls:'point-b',title:'Bug Scan Findings',category:'Bug Scan',summary:'Potential issues flagged for review.',status:'Review recommended',target:'AI Bug Scanner'},
            {id:'reports',cls:'point-c',title:'Pass-on Notes',category:'Pass-on Note',summary:'Project decisions and handover context.',status:'Updated recently',target:'Pass-on reports'},
            {id:'project',cls:'point-d',title:'Project Knowledge',category:'Project',summary:'Key decisions, evidence and open gaps.',status:'Active signal',target:'Project intelligence'},
            {id:'signals',cls:'point-e',title:'Linked Signals',category:'Intelligence',summary:'Related knowledge signals across NEXORA.',status:`${risks.length} linked signals`,target:'Knowledge radar'}
          ].map(node => (
            <button key={node.id} type="button" className={`radar-point ${node.cls}`} aria-label={`${node.title}. ${node.summary}. Click to inspect.`} onClick={() => onPage(node.target)}>
              <span className="radar-tooltip">
                <b>{node.title}</b><small className="radar-category">{node.category}</small>
                <span>{node.summary}</span><strong className="radar-impact">{node.status}</strong>
                <small className="radar-action">Click to inspect →</small>
              </span>
            </button>
          ))}
        </div>
        <div className="radar-foot"><span><i /> Signals mapped</span><b>{risks.length} active</b></div>
      </aside>
      </section>
      <section className="stats-row">
        <StatCard icon={FolderKanban} label="PROJECTS" value={projects.length} detail="In this account" />
        <StatCard icon={FileCheck2} label="PASS-ON REPORTS" value={reports.length} detail="Saved to your workspace" />
        <StatCard icon={Target} label="KNOWLEDGE SIGNALS" value={risks.length} detail="Items to review" accent />
      </section>
      <section className="quick-access-section" aria-label="Quick workspace actions">
        <div className="section-title-row quick-access-heading">
          <div><div className="eyebrow">MOVE WITH MOMENTUM</div><h2>Your workspace, at a glance.</h2></div>
          <span className="quick-access-note"><span className="live-dot" /> {githubStatus.connected ? 'GitHub connected' : 'Ready when you are'}</span>
        </div>
        <div className="quick-access-grid">
          <button className="quick-access-card" onClick={() => onPage('Projects')}>
            <span className="quick-access-icon"><FolderKanban size={19} /></span>
            <span className="quick-access-copy"><b>Project spaces</b><small>Organise work and context</small></span>
            <strong className="quick-access-count">{projects.length}</strong>
            <ArrowUpRight className="quick-access-arrow" size={17} />
          </button>
          <button className="quick-access-card" onClick={() => onPage('Repositories')}>
            <span className="quick-access-icon"><Code2 size={19} /></span>
            <span className="quick-access-copy"><b>Repositories</b><small>{githubStatus.connected ? 'Explore connected code' : 'Connect GitHub to begin'}</small></span>
            <ArrowUpRight className="quick-access-arrow" size={17} />
          </button>
          <button className="quick-access-card" onClick={() => onPage('Project intelligence')}>
            <span className="quick-access-icon"><BookOpen size={19} /></span>
            <span className="quick-access-copy"><b>Project intelligence</b><small>Decisions, evidence and gaps</small></span>
            <strong className="quick-access-count">{risks.length}</strong>
            <ArrowUpRight className="quick-access-arrow" size={17} />
          </button>
        </div>
      </section>
      <section className="overview-lower">
        <div className="section-title-row"><div><div className="eyebrow">YOUR WORKSPACES</div><h2>Pick up where it matters.</h2></div><button className="text-link" onClick={() => onPage('Projects')}>All projects <ArrowRight size={16} /></button></div>
        <div className="project-preview-grid">
          {projects.slice(0, 2).map(project => (
            <div className="project-preview" key={project._id}>
              <div className="project-preview-top"><span className="teal-icon"><Code2 size={19} /></span><span className="project-status">{project.status || 'ACTIVE'}</span></div>
              <h3>{project.name}</h3><p>{project.description || 'Project knowledge workspace.'}</p>
              <button onClick={() => onPage('Project intelligence')}>Open workspace <ArrowUpRight size={16} /></button>
            </div>
          ))}
          {projects.length === 0 && <EmptyState icon={FolderKanban} title="No projects yet" description="Create a project to start organising knowledge." />}
        </div>
      </section>
      <section className="next-step-strip">
        <div>
          <div className="eyebrow">NEXT STEP</div>
          <h3>{isMock ? 'The demo keeps GitHub turned off.' : githubStatus.connected ? 'Your GitHub account is connected.' : 'Connect GitHub to discover your repositories.'}</h3>
          <p>{isMock ? 'Use the sample workspace to explore the layout and knowledge workflow.' : githubStatus.connected ? 'Open your repository list and generate a pass-on report for any repository.' : 'Repository access is authorised by you and stored against this account.'}</p>
        </div>
        <button className="coral-button" onClick={() => onPage(isMock ? 'Projects' : 'Repositories')}>{isMock ? 'View demo projects' : 'Continue'}<ArrowRight size={17} /></button>
      </section>
    </>
  );
}

function ProjectsPage({ projects, onCreate, onUpdate, onDelete, form, setForm, busy }) {
  const [editingId, setEditingId] = useState(null);
  const [editForm, setEditForm] = useState({ name: '', description: '' });

  function beginEdit(project) {
    setEditingId(project._id);
    setEditForm({ name: project.name || '', description: project.description || '' });
  }
  async function saveEdit(id) {
    if (!editForm.name.trim()) return;
    await onUpdate(id, { name: editForm.name.trim(), description: editForm.description });
    setEditingId(null);
  }
  return (
    <>
      <PageHeading kicker="PROJECT SPACES" title="Projects, with their context." description="A focused home for each project's sources, decisions, risks and transition history." />
      <div className="form-panel">
        <div className="form-panel-heading"><div className="teal-icon"><Plus size={19} /></div><div><h3>Create a project space</h3><p>Give the knowledge a clear place to live.</p></div></div>
        <form className="project-create-form" onSubmit={onCreate}>
          <input required placeholder="Project name" value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} />
          <input placeholder="Short description (optional)" value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} />
          <button className="coral-button" disabled={busy}>Create project <ArrowRight size={16} /></button>
        </form>
      </div>
      <div className="section-title-row spaced"><div><div className="eyebrow">ACCOUNT PROJECTS</div><h2>{projects.length} project spaces</h2></div></div>
      <div className="project-list">
        {projects.map(p => (
          <article className="project-list-card" key={p._id}>
            <div className="teal-icon large-icon"><FolderKanban size={23} /></div>
            <div className="project-list-copy">
              {editingId === p._id ? (
                <div style={{ display: 'grid', gap: 8 }}>
                  <input value={editForm.name} onChange={e => setEditForm({ ...editForm, name: e.target.value })} />
                  <input value={editForm.description} onChange={e => setEditForm({ ...editForm, description: e.target.value })} placeholder="Description" />
                </div>
              ) : (
                <><h3>{p.name}</h3><p>{p.description || 'No description added yet.'}</p></>
              )}
              <span>{p.status || 'active'} · Created {new Date(p.createdAt).toLocaleDateString()}</span>
            </div>
            <div className="project-actions">
              {editingId === p._id ? (
                <>
                  <button className="coral-button" disabled={busy} onClick={() => saveEdit(p._id)}>Save</button>
                  <button className="outline-button" onClick={() => setEditingId(null)}>Cancel</button>
                </>
              ) : (
                <>
                  <button className="outline-button" onClick={() => beginEdit(p)}><Pencil size={14} /> Edit</button>
                  <button className="outline-button" onClick={() => navigator.clipboard?.writeText(p.name)}>Copy name</button>
                  <button className="outline-button danger-outline" disabled={busy} onClick={() => onDelete(p._id)}><Trash2 size={14} /> Delete</button>
                </>
              )}
            </div>
          </article>
        ))}
        {!projects.length && <EmptyState icon={FolderKanban} title="Your first project starts here" description="Create a project space above. You can connect it to repository reports and add supporting knowledge." />}
      </div>
    </>
  );
}

function RepositoriesPage({ connected, login, repos, filtered, search, setSearch, onConnect, onLoad, onReport, onBulkReport, selection, setSelection, transferRequests = [], busy, notice, apiRequest, sessionToken }) {
  const [docsBusyFor, setDocsBusyFor] = useState('');
  const [docsResult, setDocsResult] = useState(null);
  const [docsError, setDocsError] = useState('');
  const [groupBy, setGroupBy] = useState('owner');

  async function generateDocs(fullName) {
    setDocsBusyFor(fullName); setDocsError(''); setDocsResult(null);
    try {
      const result = await apiRequest('/github/documentation', { method: 'POST', body: JSON.stringify({ fullName }) }, sessionToken);
      if (readStorage('nexora_token', '') !== sessionToken) return;
      setDocsResult(result);
    } catch (e) { setDocsError(e.message); }
    finally { setDocsBusyFor(''); }
  }
  function downloadDocs() {
    if (!docsResult) return;
    const blob = new Blob([docsResult.markdown], { type: 'text/markdown' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${docsResult.fullName.split('/').pop() || 'README'}_README.md`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const visibleIds = filtered.map(repo => repo.fullName);
  const allVisibleSelected = visibleIds.length > 0 && visibleIds.every(name => selection.includes(name));
  const toggleRepo = name => setSelection(current => current.includes(name) ? current.filter(item => item !== name) : [...current, name]);
  const toggleVisible = () => setSelection(current => allVisibleSelected ? current.filter(name => !visibleIds.includes(name)) : [...new Set([...current, ...visibleIds])]);
  const groups = groupBy === 'none' ? { Repositories: filtered } : filtered.reduce((acc, repo) => {
    const key = groupBy === 'owner' ? (repo.fullName.split('/')[0] || 'Unknown owner') : groupBy === 'language' ? (repo.language || 'Other / Unknown language') : (repo.private ? 'Private repositories' : 'Public repositories');
    (acc[key] ||= []).push(repo); return acc;
  }, {});

  const renderRepo = repo => (
    <article className={`repo-card ${selection.includes(repo.fullName) ? 'repo-card-selected' : ''}`} key={repo.id}>
      <div className="repo-card-top">
        <label className="repo-select"><input type="checkbox" checked={selection.includes(repo.fullName)} onChange={() => toggleRepo(repo.fullName)} /> Manage</label>
        <span className={`visibility ${repo.private ? 'private' : ''}`}>{repo.private ? 'PRIVATE' : 'PUBLIC'}</span>
      </div>
      <h3>{repo.name}</h3>
      <a href={repo.htmlUrl} target="_blank" rel="noreferrer" className="repo-full-name">{repo.fullName} <ArrowUpRight size={13} /></a>
      <p>{repo.description || 'No repository description provided.'}</p>
      <div className="repo-meta"><span>{repo.language || 'Language not set'}</span><span>★ {repo.stars}</span><span>Updated {new Date(repo.updatedAt).toLocaleDateString()}</span></div>
      <div className="repo-transfer-status">
        <span className="eyebrow">TRANSFER STATUS</span>
        {transferRequests.filter(req => req.repoFullName === repo.fullName).length
          ? transferRequests.filter(req => req.repoFullName === repo.fullName).map(req => (
            <div className="repo-transfer-row" key={req._id}><b>{req.status || 'unknown'}</b><span>{req.requesterId ? 'Handover request' : 'Transfer'}</span><small>{new Date(req.createdAt).toLocaleDateString()}</small></div>
          ))
          : <span className="repo-transfer-empty">No transfer activity</span>}
      </div>
      <div className="repo-card-actions">
        <button className="coral-button report-button" onClick={() => onReport(repo.fullName)} disabled={busy}>Create pass-on report <ArrowRight size={16} /></button>
        <button className="outline-button report-button" onClick={() => generateDocs(repo.fullName)} disabled={busy || Boolean(docsBusyFor)}>
          <BookOpen size={16} />{docsBusyFor === repo.fullName ? 'Generating documentation…' : 'Generate README & project docs'}
        </button>
      </div>
    </article>
  );

  return (
    <>
      {docsError && <p className="form-note" role="status">{docsError}</p>}
      {docsResult && (
        <div className="repo-docs-panel">
          <div className="repo-docs-head">
            <div><h2>Generated documentation</h2><p>{docsResult.fullName} · {docsResult.provider}</p></div>
            <button className="coral-button" onClick={downloadDocs}><FileText size={16} /> Download README.md</button>
            <button className="outline-button" onClick={() => setDocsResult(null)}>Close</button>
          </div>
          <pre>{docsResult.markdown}</pre>
        </div>
      )}
      <PageHeading kicker="GITHUB SOURCE CONNECTION" title="Your work, across repositories." description="Organise repositories into groups, search, select, and manage multiple projects faster." action={connected ? <button className="outline-button" onClick={onLoad} disabled={busy}><RefreshCw size={16} /> Refresh repositories</button> : null} />
      {!connected ? (
        <div className="github-connect-panel">
          <div className="github-panel-icon"><Github size={36} /></div>
          <div className="github-connect-copy"><div className="eyebrow">AUTHORISE YOUR ACCOUNT</div><h2>Bring your repositories into NEXORA.</h2><p>Connect through GitHub OAuth. NEXORA will use your authorised GitHub access to list accessible repositories and read repository history for reports.</p><button className="coral-button" onClick={onConnect} disabled={busy}>Connect GitHub profile <ArrowRight size={17} /></button></div>
          <div className="github-permission-note"><ShieldCheck size={20} /><span>Private repositories are visible only when your GitHub authorisation grants access. The connection is tied to this NEXORA account.</span></div>
        </div>
      ) : (
        <>
          <div className="connected-banner">
            <div className="connected-icon"><Check size={18} /></div>
            <div><b>GitHub connected{login ? ` as @${login}` : ''}</b><span>Repository access is active for this NEXORA account.</span></div>
            <button className="text-link" onClick={onLoad}>Load repositories <ArrowRight size={15} /></button>
          </div>
          {notice && <p className="form-note" role="status">{notice}</p>}
          <div className="repository-toolbar">
            <div><div className="eyebrow">REPOSITORY MANAGEMENT</div><h2>{repos.length ? `${repos.length} repositories found` : 'Your repository library'}</h2></div>
            <div className="repo-search"><Search size={17} /><input placeholder="Search repositories..." value={search} onChange={e => setSearch(e.target.value)} /></div>
          </div>
          {repos.length > 0 && (
            <div className="repo-management-bar">
              <label className="repo-select-all"><input type="checkbox" checked={allVisibleSelected} onChange={toggleVisible} /> Select all visible</label>
              <span>{selection.length} selected</span>
              <button className="coral-button" onClick={() => onBulkReport(selection)} disabled={busy || !selection.length}><FileText size={16} /> Generate reports for selected ({selection.length})</button>
              <button className="outline-button" onClick={() => setSelection([])} disabled={!selection.length}>Clear selection</button>
              <label className="repo-group-control">Group by <select value={groupBy} onChange={e => setGroupBy(e.target.value)}><option value="owner">Owner</option><option value="language">Language</option><option value="visibility">Visibility</option><option value="none">No grouping</option></select></label>
            </div>
          )}
          {repos.length === 0
            ? <EmptyState icon={Github} title="Ready to discover your repositories?" description="Load all repositories available to your GitHub account." action={<button className="coral-button" onClick={onLoad} disabled={busy}>Load repositories <ArrowRight size={16} /></button>} />
            : filtered.length === 0
              ? <EmptyState icon={Search} title="No repositories match" description="Try a different search term." />
              : <div className="repo-groups">{Object.entries(groups).map(([name, items]) => <section className="repo-group" key={name}><div className="repo-group-heading"><h3>{name}</h3><span>{items.length} {items.length === 1 ? 'repository' : 'repositories'}</span></div><div className="repo-grid">{items.map(renderRepo)}</div></section>)}</div>}
        </>
      )}
    </>
  );
}

function ReportsPage({ reports, selected, onOpen, onClear, onApprove }) {
  if (selected) {
    return (
      <>
        <PageHeading kicker="DEVELOPER TRANSITION DOCUMENT" title="Pass-on report" description={selected.repoFullName || selected.title} action={<div className="report-actions"><span className={`review-state ${selected.status === 'approved' ? 'approved' : ''}`}>{selected.status === 'approved' ? 'APPROVED' : 'PENDING REVIEW'}</span>{selected.status !== 'approved' && <button className="coral-button" onClick={onApprove}><Check size={16} /> Approve report</button>}<button className="outline-button" onClick={onClear}>Back to reports</button></div>} />
        <ReportContent report={selected.report || {}} createdAt={selected.createdAt} />
      </>
    );
  }
  return (
    <>
      <PageHeading kicker="EVIDENCE-BACKED HANDOVERS" title="Knowledge, ready to pass on." description="Reports generated from repository evidence, saved to your account and ready for review." />
      <div className="report-list">
        {reports.map(report => (
          <button className="report-list-card" key={report._id} onClick={() => onOpen(report)}>
            <span className="report-file-icon"><FileCheck2 size={23} /></span>
            <span className="report-list-copy"><b>{report.repoFullName || report.title}</b><small>{report.summary || 'Pass-on report'} · {new Date(report.createdAt).toLocaleString()}</small></span>
            <ArrowUpRight size={18} />
          </button>
        ))}
        {!reports.length && <EmptyState icon={FileCheck2} title="No pass-on reports yet" description="Connect GitHub, open a repository and ask NEXORA to create its first report." />}
      </div>
    </>
  );
}

function ReportContent({ report, createdAt }) {
  const groups = [
    ['Project purpose', report.projectPurpose], ['Architecture & technology', report.architectureAndTechnology], ['Dependencies & runtime', report.dependenciesAndRuntime],
    ['Setup', report.setup], ['Recent activity', report.recentActivity], ['Open work', report.openWork], ['Pull requests', report.pullRequests],
    ['Ownership & contributors', report.ownershipAndContributors], ['Knowledge dependencies', report.knowledgeDependencies], ['Decisions & conventions', report.decisionsAndConventions],
    ['Risks & knowledge gaps', report.risksAndKnowledgeGaps], ['Recommended next steps', report.recommendedNextSteps]
  ];
  return (
    <div className="report-document">
      <div className="report-document-head">
        <div className="eyebrow">GENERATED {createdAt ? new Date(createdAt).toLocaleString() : ''}</div>
        <h2>{report.repository?.fullName || report.repository?.full_name || 'Repository handover'}</h2>
        <p>{report.executiveSummary}</p>
        <span className="report-provider">Analysis: {report.aiProvider || 'NEXORA'} · Confidence: {report.confidenceLevel || 'not assessed'}</span>
      </div>
      {groups.map(([title, value]) => value && (
        <section className="report-section" key={title}>
          <h3>{title}</h3>
          {Array.isArray(value) ? <ul>{value.map((item, i) => <li key={i}>{typeof item === 'string' ? item : JSON.stringify(item)}</li>)}</ul> : <p>{value}</p>}
        </section>
      ))}
      {report.riskSignals?.length > 0 && (
        <section className="report-section">
          <h3>Actionable knowledge-risk signals</h3>
          <div className="report-risk-grid">
            {report.riskSignals.map((risk, i) => (
              <article className="report-risk-card" key={i}>
                <div className="report-risk-top"><b>{risk.title}</b><span className={`risk-level ${risk.severity || 'medium'}`} /><small>{String(risk.severity || 'medium').toUpperCase()} · {(risk.category || 'other').replaceAll('_', ' ')}</small></div>
                <p>{risk.description}</p><p><strong>Recommended action:</strong> {risk.recommendedAction}</p>
                {risk.evidenceIds?.length > 0 && <small>Evidence: {risk.evidenceIds.join(', ')}</small>}
              </article>
            ))}
          </div>
        </section>
      )}
      {report.coverageNotes?.length > 0 && <section className="report-section"><h3>Evidence coverage</h3><ul>{report.coverageNotes.map((item, i) => <li key={i}>{item}</li>)}</ul></section>}
      {report.sourceEvidence?.length > 0 && (
        <section className="report-section">
          <h3>Source evidence</h3>
          <div className="evidence-list">{report.sourceEvidence.map((item, i) => <div key={i}><b>{item.source}</b><p>{item.detail}</p>{item.url && <a className="evidence-link" href={item.url} target="_blank" rel="noreferrer">Open source <ArrowUpRight size={12} /></a>}</div>)}</div>
        </section>
      )}
      {report.aiGenerationError && <div className="report-limitation"><AlertTriangle size={17} /><p>{report.aiGenerationError}</p></div>}
      {report.reviewGuidance && <p className="form-note instruction-note">{report.reviewGuidance}</p>}
      {report.limitation && <div className="report-limitation"><AlertTriangle size={17} /><p>{report.limitation}</p></div>}
    </div>
  );
}

function MemoryPage({ sources, projects = [], reports, form, setForm, onAdd, busy, isMock, analysis, analysisBusy, onAnalyze, reconstruction, reconstructionBusy, onReconstruct }) {
  const reconstructionView = reconstruction || (() => {
    const saved = [...reports].filter(item => item.report?.kind === 'project_reconstruction').sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0))[0];
    return saved ? { reconstruction: saved.report, reportId: String(saved._id), provider: saved.aiProvider || 'Saved report', evidenceCount: saved.report.evidenceCount || 0, generatedAt: saved.report.generatedAt || saved.createdAt } : null;
  })();
  const [fileNotice, setFileNotice] = useState('');
  async function readSourceFile(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    if (file.size > 500000) { setFileNotice('Please keep source files under 500 KB for this first version.'); event.target.value = ''; return; }
    const extension = file.name.split('.').pop().toLowerCase();
    if (!['txt', 'md', 'csv', 'json'].includes(extension)) { setFileNotice('For now, upload .txt, .md, .csv or .json exports.'); event.target.value = ''; return; }
    try {
      const content = await file.text();
      setForm(previous => ({ ...previous, name: previous.name || file.name, content }));
      setFileNotice(`Loaded ${file.name}. Review the extracted text, then save it to project memory.`);
    } catch { setFileNotice('This file could not be read as text.'); }
    finally { event.target.value = ''; }
  }
  const sections = [
    ['Architecture findings', analysis?.report?.architectureFindings], ['Key decisions', analysis?.report?.keyDecisions],
    ['Tasks & delivery signals', analysis?.report?.taskAndDeliverySignals], ['Meeting outcomes', analysis?.report?.meetingOutcomes],
    ['Knowledge gaps', analysis?.report?.knowledgeGaps], ['Recommended actions', analysis?.report?.recommendedActions]
  ];
  const hasNonReconReport = reports.some(report => report.report && report.report.kind !== 'project_reconstruction');

  return (
    <>
      <PageHeading kicker="AI-POWERED PROJECT KNOWLEDGE RECONSTRUCTION" title="Rebuild the story behind the project." description="Reconstruct project history, architecture, technical decisions, dependencies, unfinished work and handover knowledge from connected evidence." action={<button className="coral-button" onClick={onReconstruct} disabled={reconstructionBusy || isMock || (!sources.length && !hasNonReconReport)}><Sparkles size={17} />{reconstructionBusy ? 'Reconstructing...' : 'Reconstruct project'}</button>} />
      <section className="reconstruction-guide"><p className="reconstruction-guide-description">Automatically extract important decisions, responsibilities, dependencies, unfinished tasks, and unresolved questions.</p></section>
      <div className="intelligence-source-strip">
        <div><span className="teal-icon"><Github size={18} /></span><b>GitHub repositories</b><small>Connect in Repositories; saved pass-on reports are included automatically.</small></div>
        <div><span className="teal-icon"><FileText size={18} /></span><b>Project documents</b><small>Upload text/Markdown exports or paste technical documentation.</small></div>
        <div><span className="teal-icon"><LayoutDashboard size={18} /></span><b>Task boards</b><small>Add CSV exports with task names, owners, status and due dates.</small></div>
        <div><span className="teal-icon"><Users size={18} /></span><b>Meeting notes</b><small>Save decisions, blockers, action items and meeting summaries.</small></div>
      </div>
      <div className="memory-layout">
        <form className="memory-form" onSubmit={onAdd}>
          <div className="eyebrow">INGEST PROJECT KNOWLEDGE</div><h2>Add a source.</h2>
          <label>Source type<select value={form.type} onChange={e => setForm({ ...form, type: e.target.value })}><option>Project document</option><option>Task board</option><option>Meeting notes</option><option>Text note</option></select></label>
          {projects.length > 0 && (
            <label>Linked project (optional)
              <select value={form.projectId || ''} onChange={e => setForm({ ...form, projectId: e.target.value })}>
                <option value="">Workspace-level source</option>
                {projects.map(p => <option key={p._id} value={p._id}>{p.name}</option>)}
              </select>
            </label>
          )}
          <label>Source title<input required value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} placeholder="e.g. Sprint 4 task export" /></label>
          <label className="source-file-label">Import text file<input type="file" accept=".txt,.md,.csv,.json,text/plain,text/markdown,text/csv,application/json" onChange={readSourceFile} /></label>
          {fileNotice && <p className="form-note">{fileNotice}</p>}
          <label>Source content<textarea required rows="9" value={form.content} onChange={e => setForm({ ...form, content: e.target.value })} placeholder="Paste requirements, task rows, meeting notes, decisions or technical context..." /></label>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <button className="coral-button" disabled={busy}>Save source <ArrowRight size={16} /></button>
            <button type="button" className="outline-button" disabled={analysisBusy || (!sources.length && !hasNonReconReport)} onClick={onAnalyze}>{analysisBusy ? 'Analysing…' : 'Run cross-source analysis'}</button>
          </div>
          <p className="form-note instruction-note"><LockKeyhole size={13} /> Content is private to this workspace. Secrets are redacted before storage.</p>
        </form>
        <div className="memory-library">
          <div className="section-title-row"><div><div className="eyebrow">CONNECTED KNOWLEDGE</div><h2>{sources.length} saved sources</h2></div></div>
          {sources.map(source => <article className="source-card" key={source._id}><span className="teal-icon"><FileText size={18} /></span><div><b>{source.name}</b><p>{source.summary || source.content?.slice(0, 180)}</p><small>{source.type || 'Project document'} · {new Date(source.createdAt).toLocaleDateString()}</small></div></article>)}
          {!sources.length && <EmptyState icon={BookOpen} title="Your project memory is empty" description={isMock ? 'Add demonstration notes to explore source ingestion.' : 'Connect GitHub and add a project document, task export or meeting note to get started.'} />}
          {reconstructionView && (
            <section className="reconstruction-result">
              <div className="analysis-result-head"><div><div className="eyebrow">SAVED KNOWLEDGE RECONSTRUCTION</div><h2>{reconstructionView.reconstruction.projectIdentity}</h2></div><span className="evidence-tag">{reconstructionView.provider}</span></div>
              <p className="analysis-overview">{reconstructionView.reconstruction.executiveReconstruction}</p>
              <div className="analysis-meta">{reconstructionView.evidenceCount} evidence source(s) · Generated {new Date(reconstructionView.generatedAt).toLocaleString()} · Saved report {reconstructionView.reportId}</div>
              {reconstructionView.reconstruction.projectTimeline?.length > 0 && <div className="analysis-section"><h3>Project timeline</h3>{reconstructionView.reconstruction.projectTimeline.map((item, index) => <article className="reconstruction-item" key={index}><b>{item.event}</b><span>{item.dateOrPeriod} · {item.status}</span><p>{item.evidence}</p></article>)}</div>}
              {reconstructionView.reconstruction.architecture?.length > 0 && <div className="analysis-section"><h3>Reconstructed architecture</h3>{reconstructionView.reconstruction.architecture.map((item, index) => <article className="reconstruction-item" key={index}><b>{item.component}</b><p>{item.responsibility}</p><small>Technologies: {item.technologies.join(', ') || 'Not identified'}</small><p>{item.relationships.join(' · ')}</p><small>Evidence: {item.evidence} · Confidence: {item.confidence}</small></article>)}</div>}
              {reconstructionView.reconstruction.keyDecisions?.length > 0 && <div className="analysis-section"><h3>Key decisions</h3>{reconstructionView.reconstruction.keyDecisions.map((item, index) => <article className="reconstruction-item" key={index}><b>{item.decision} <span className="reconstruction-status">{item.status}</span></b><p>{item.rationale}</p><small>Evidence: {item.evidence}</small></article>)}</div>}
              {reconstructionView.reconstruction.dependencies?.length > 0 && <div className="analysis-section"><h3>Dependencies</h3>{reconstructionView.reconstruction.dependencies.map((item, index) => <article className="reconstruction-item" key={index}><b>{item.name}</b><p>{item.purpose}</p><small>Depends on: {item.dependsOn.join(', ') || 'Not established'} · {item.evidence}</small></article>)}</div>}
              {reconstructionView.reconstruction.unfinishedWork?.length > 0 && <div className="analysis-section"><h3>Unfinished work</h3>{reconstructionView.reconstruction.unfinishedWork.map((item, index) => <article className="reconstruction-item" key={index}><b>{item.item}</b><p>{item.whyItAppearsOpen}</p><small>Next: {item.suggestedNextStep}</small><p>Evidence: {item.evidence} · Confidence: {item.confidence}</p></article>)}</div>}
              {reconstructionView.reconstruction.peopleAndKnowledge?.length > 0 && <div className="analysis-section"><h3>People & knowledge signals</h3>{reconstructionView.reconstruction.peopleAndKnowledge.map((item, index) => <article className="reconstruction-item" key={index}><b>{item.personOrRole}</b><p>{item.observedContribution} · {item.knowledgeArea}</p><small>Evidence: {item.evidence}</small></article>)}</div>}
              {reconstructionView.reconstruction.contradictions?.length > 0 && <div className="analysis-section"><h3>Conflicting evidence to verify</h3>{reconstructionView.reconstruction.contradictions.map((item, index) => <article className="reconstruction-item" key={index}><b>{item.topic}</b><p>{item.conflictingEvidence}</p><small>Verify: {item.needsVerification}</small></article>)}</div>}
              {reconstructionView.reconstruction.knowledgeGaps?.length > 0 && <div className="analysis-section"><h3>Knowledge gaps</h3><ul>{reconstructionView.reconstruction.knowledgeGaps.map((item, index) => <li key={index}>{item}</li>)}</ul></div>}
              {reconstructionView.reconstruction.handoverChecklist?.length > 0 && <div className="analysis-section"><h3>Incoming maintainer checklist</h3><ul>{reconstructionView.reconstruction.handoverChecklist.map((item, index) => <li key={index}>{item}</li>)}</ul></div>}
              <div className="analysis-section"><h3>Confidence & limitations</h3><p>{reconstructionView.reconstruction.confidenceSummary}</p><ul>{reconstructionView.reconstruction.limitations?.map((item, index) => <li key={index}>{item}</li>)}</ul></div>
            </section>
          )}
          {analysis && (
            <section className="analysis-result">
              <div className="analysis-result-head"><div><div className="eyebrow">CROSS-SOURCE ANALYSIS</div><h2>Project intelligence report</h2></div><span className="evidence-tag">{analysis.provider}</span></div>
              <p className="analysis-overview">{analysis.report.projectOverview}</p>
              <div className="analysis-meta">{analysis.sourceCount} uploaded source(s) · {analysis.repositoryReportCount} GitHub report(s) · {new Date(analysis.analysedAt).toLocaleString()}</div>
              {sections.map(([title, items]) => items?.length ? <div className="analysis-section" key={title}><h3>{title}</h3><ul>{items.map((item, index) => <li key={index}>{item}</li>)}</ul></div> : null)}
              {analysis.report.risks?.length > 0 && <div className="analysis-section"><h3>Risk signals</h3>{analysis.report.risks.map((risk, index) => <article className="analysis-risk" key={index}><b><span className={`risk-level ${risk.severity}`} />{risk.title}</b><p>{risk.detail}</p><small>Evidence: {risk.evidence}</small><p>Next: {risk.recommendedAction}</p></article>)}</div>}
              <div className="analysis-section"><h3>Evidence used</h3><ul>{analysis.report.evidenceUsed?.map((item, index) => <li key={index}>{item}</li>)}</ul><small>Confidence: {analysis.report.confidence}</small></div>
            </section>
          )}
        </div>
      </div>
    </>
  );
}

function RadarPage({ risks, projects, onScan }) {
  return (
    <>
      <PageHeading kicker="KNOWLEDGE LOSS RADAR" title="See the gaps before they grow." description="Spot projects with missing source material and keep unresolved context visible." action={<button className="coral-button" onClick={onScan}><Target size={17} /> Run knowledge scan</button>} />
      <div className="radar-intro"><div className="radar-number">{risks.length.toString().padStart(2, '0')}</div><div><h2>Open knowledge signals</h2><p>{risks.length ? 'These items deserve a review before a project changes hands.' : 'No open signals in this workspace. Run a scan after adding project sources.'}</p></div></div>
      <div className="risk-list">
        {risks.map(risk => <article className="risk-card" key={risk._id}><span className={`risk-level ${risk.severity}`} /><div><h3>{risk.title}</h3><p>{risk.description}</p><small>{risk.severity || 'Review'} · {risk.projectId ? 'Project signal' : 'Workspace signal'}</small></div></article>)}
        {!risks.length && <EmptyState icon={ShieldCheck} title="No active knowledge gaps" description={`${projects.length} project(s) currently have no open signals in this workspace.`} />}
      </div>
    </>
  );
}

function AssistantPage({ chat, question, setQuestion, onSubmit, isMock, configured, chatTyping, voiceListening, onVoice }) {
  return (
    <>
      <PageHeading kicker="SOURCE-LINKED AI ASSISTANT" title="Ask what your team knows." description="Ask about project decisions, repository activity, open work and what an incoming developer should understand." />
      <div className="assistant-shell">
        <div className="assistant-topline"><span className="assistant-orb"><Bot size={21} /></span><div><b>NEXORA Intelligence</b><small>{configured ? 'Groq API available · evidence-first responses' : 'Evidence retrieval active · configure GROQ_API_KEY for AI synthesis'}</small></div><span className="evidence-tag"><ShieldCheck size={14} /> Evidence-first</span></div>
        <div className="chat-transcript">
          {chat.map((item, index) => (
            <div className={`chat-line ${item.role}`} key={index}>
              <span className="chat-badge">{item.role === 'assistant' ? <Sparkles size={15} /> : 'Y'}</span>
              <div className="chat-bubble"><p style={{ whiteSpace: 'pre-wrap' }}>{item.text}</p>{item.role === 'assistant' && !item.text && <span className="stream-dots"><i /><i /><i /></span>}{item.sources?.length > 0 && <div className="chat-sources">Sources: {[...new Set(item.sources)].join(' · ')}</div>}</div>
            </div>
          ))}
        </div>
        <form className="chat-composer" onSubmit={onSubmit}>
          <input value={question} onChange={e => setQuestion(e.target.value)} placeholder="Ask about your project memory..." />
          <button type="button" className={`outline-button voice-button ${voiceListening ? 'listening' : ''}`} onClick={onVoice}>{voiceListening ? 'Listening…' : 'Voice 🎙'}</button>
          <button className="coral-button" disabled={chatTyping}><Send size={17} /> Send</button>
        </form>
        <div className="assistant-foot"><LockKeyhole size={13} /> {isMock ? 'Demo responses use sample workspace records.' : 'Chat history is saved in this browser for this account.'}</div>
      </div>
    </>
  );
}

function SettingsPage({ user, isMock, githubStatus, ai, storage, onConnect, onDisconnect }) {
  return (
    <>
      <PageHeading kicker="ACCOUNT & WORKSPACE" title="Your settings, your workspace." description="Review connected providers, data persistence and account access." />
      <div className="settings-stack">
        <section className="settings-card"><div className="settings-card-icon"><Users size={21} /></div><div className="settings-card-body"><div className="eyebrow">ACCOUNT</div><h2>{user?.name}</h2><p>{user?.email} · {isMock ? 'Mock workspace' : 'Account-specific workspace'}</p><span className="setting-status"><Check size={14} /> Data is scoped to this {isMock ? 'demo workspace' : 'account'}</span></div></section>
        <section className="settings-card"><div className="settings-card-icon"><Database size={21} /></div><div className="settings-card-body"><div className="eyebrow">DATABASE</div><h2>{storage === 'mongodb' ? 'MongoDB connected' : storage === 'mock-json' ? 'Isolated mock JSON database' : 'Local persistent JSON store'}</h2><p>{storage === 'mongodb' ? 'Account records are stored in the configured MongoDB database.' : storage === 'mock-json' ? 'Sample workspace records are stored separately in server/data/nexora-mock-db.json and never mix with real account data.' : 'Account data is persisted in server/data/nexora-db.json. Set MONGO_URI in server/.env to use MongoDB.'}</p><span className="setting-status"><Check size={14} /> Persistence active</span></div></section>
        <section className="settings-card"><div className="settings-card-icon"><Sparkles size={21} /></div><div className="settings-card-body"><div className="eyebrow">AI PROVIDER</div><h2>{ai?.configured ? 'Groq API configured' : 'Evidence retrieval fallback'}</h2><p>{ai?.configured ? `Model: ${ai.model}. Structured AI responses are enabled.` : 'Add GROQ_API_KEY to Render to enable Groq-powered structured analysis and answers.'}</p><span className="setting-status">{ai?.configured ? 'Groq ready' : 'Fallback available'}</span></div></section>
        {!isMock && (
          <section className="settings-card">
            <div className="settings-card-icon"><Github size={21} /></div>
            <div className="settings-card-body">
              <div className="eyebrow">GITHUB SOURCE CONNECTION</div>
              <h2>{githubStatus.connected ? `Connected${githubStatus.login ? ` as @${githubStatus.login}` : ''}` : 'GitHub is not connected'}</h2>
              <p>Connect GitHub to list accessible repositories and generate repository-specific pass-on reports.</p>
              {githubStatus.connected ? <button className="outline-button danger-outline" onClick={onDisconnect}>Disconnect GitHub</button> : <button className="coral-button" onClick={onConnect}>Connect GitHub <ArrowRight size={16} /></button>}
            </div>
          </section>
        )}
      </div>
    </>
  );
}

createRoot(document.getElementById('root')).render(<App />);