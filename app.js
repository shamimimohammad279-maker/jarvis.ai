// ============================================
// JARVIS AI - Complete PWA Application
// ============================================

class JarvisApp {
  constructor() {
    this.state = {
      chats: [],
      currentChatId: null,
      settings: this.loadSettings(),
      isGenerating: false,
      abortController: null,
      isRecording: false,
    };
    this.recognition = null;
    this.init();
  }

  // ===== INIT =====
  init() {
    this.loadChats();
    this.applySettings();
    this.bindEvents();
    this.renderChatList();
    this.registerServiceWorker();
    this.updateModelInfo();
    this.checkOnlineStatus();
    window.addEventListener('online', () => this.checkOnlineStatus());
    window.addEventListener('offline', () => this.checkOnlineStatus());
  }

  // ===== SETTINGS =====
  defaultSettings() {
    return {
      apiUrl: 'https://api.openai.com/v1',
      apiKey: '',
      model: 'gpt-4o-mini',
      systemPrompt: 'تو جارویس هستی، یک دستیار هوشمند، دقیق و مفید. به زبان فارسی پاسخ بده مگر اینکه کاربر زبان دیگری بخواهد.',
      temperature: 0.7,
      maxTokens: 2000,
      fontSize: 16,
      stream: true,
      autoScroll: true,
      theme: 'dark',
    };
  }

  loadSettings() {
    try {
      const saved = localStorage.getItem('jarvis_settings');
      return saved ? { ...this.defaultSettings(), ...JSON.parse(saved) } : this.defaultSettings();
    } catch {
      return this.defaultSettings();
    }
  }

  saveSettings() {
    localStorage.setItem('jarvis_settings', JSON.stringify(this.state.settings));
  }

  applySettings() {
    const s = this.state.settings;
    document.documentElement.style.setProperty('--font-size', s.fontSize + 'px');
    document.documentElement.setAttribute('data-theme', s.theme);
    document.getElementById('themeIcon').textContent = s.theme === 'dark' ? '🌙' : '☀️';
    document.getElementById('themeText').textContent = s.theme === 'dark' ? 'حالت تاریک' : 'حالت روشن';

    // Fill settings modal
    document.getElementById('apiUrl').value = s.apiUrl;
    document.getElementById('apiKey').value = s.apiKey;
    document.getElementById('modelName').value = s.model;
    document.getElementById('systemPrompt').value = s.systemPrompt;
    document.getElementById('temperature').value = s.temperature;
    document.getElementById('tempValue').textContent = s.temperature;
    document.getElementById('maxTokens').value = s.maxTokens;
    document.getElementById('maxTokensValue').textContent = s.maxTokens;
    document.getElementById('fontSize').value = s.fontSize;
    document.getElementById('streamEnabled').checked = s.stream;
    document.getElementById('autoScroll').checked = s.autoScroll;
  }

  // ===== CHATS =====
  loadChats() {
    try {
      const saved = localStorage.getItem('jarvis_chats');
      if (saved) {
        this.state.chats = JSON.parse(saved);
      }
    } catch { this.state.chats = []; }
  }

  saveChats() {
    localStorage.setItem('jarvis_chats', JSON.stringify(this.state.chats));
  }

  getCurrentChat() {
    return this.state.chats.find(c => c.id === this.state.currentChatId);
  }

  createChat() {
    const chat = {
      id: 'chat_' + Date.now() + '_' + Math.random().toString(36).substr(2, 6),
      title: 'گفتگوی جدید',
      messages: [],
      createdAt: Date.now(),
    };
    this.state.chats.unshift(chat);
    this.state.currentChatId = chat.id;
    this.saveChats();
    this.renderChatList();
    this.renderMessages();
    return chat;
  }

  switchChat(id) {
    this.state.currentChatId = id;
    this.renderChatList();
    this.renderMessages();
    this.closeSidebar();
  }

  deleteChat(id, e) {
    e && e.stopPropagation();
    this.state.chats = this.state.chats.filter(c => c.id !== id);
    if (this.state.currentChatId === id) {
      this.state.currentChatId = this.state.chats[0]?.id || null;
    }
    this.saveChats();
    this.renderChatList();
    this.renderMessages();
    this.toast('گفتگو حذف شد', 'success');
  }

  clearCurrentChat() {
    const chat = this.getCurrentChat();
    if (!chat) return;
    if (!confirm('پیام‌های این گفتگو پاک شود؟')) return;
    chat.messages = [];
    this.saveChats();
    this.renderMessages();
  }

  // ===== RENDER =====
  renderChatList() {
    const el = document.getElementById('chatList');
    el.innerHTML = '';
    this.state.chats.forEach(chat => {
      const item = document.createElement('div');
      item.className = 'chat-item' + (chat.id === this.state.currentChatId ? ' active' : '');
      item.innerHTML = `
        <span class="chat-item-title">${this.escapeHtml(chat.title)}</span>
        <button class="chat-item-delete" title="حذف">🗑</button>
      `;
      item.onclick = () => this.switchChat(chat.id);
      item.querySelector('.chat-item-delete').onclick = (e) => this.deleteChat(chat.id, e);
      el.appendChild(item);
    });
  }

  renderMessages() {
    const chat = this.getCurrentChat();
    const messagesEl = document.getElementById('messages');
    const welcomeEl = document.getElementById('welcome');
    messagesEl.innerHTML = '';

    if (!chat || chat.messages.length === 0) {
      welcomeEl.style.display = 'block';
      return;
    }
    welcomeEl.style.display = 'none';

    chat.messages.forEach((msg, i) => {
      messagesEl.appendChild(this.createMessageEl(msg, i));
    });

    this.scrollToBottom();
  }

  createMessageEl(msg, index) {
    const div = document.createElement('div');
    div.className = `message ${msg.role}`;
    const avatar = msg.role === 'user' ? '👤' : '◉';
    div.innerHTML = `
      <div class="message-avatar">${avatar}</div>
      <div class="message-content">
        <div class="message-bubble">${this.renderMarkdown(msg.content)}</div>
        <div class="message-actions">
          <button class="message-action-btn copy-btn">📋 کپی</button>
        </div>
      </div>
    `;
    div.querySelector('.copy-btn').onclick = () => {
      navigator.clipboard.writeText(msg.content);
      this.toast('کپی شد', 'success');
    };
    return div;
  }

  appendMessage(role, content) {
    const chat = this.getCurrentChat();
    if (!chat) return;
    chat.messages.push({ role, content, ts: Date.now() });
    if (role === 'user' && chat.messages.length === 1) {
      chat.title = content.slice(0, 30) + (content.length > 30 ? '...' : '');
    }
    this.saveChats();
    this.renderChatList();
    this.renderMessages();
  }

  // ===== MARKDOWN =====
  escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  }

  renderMarkdown(text) {
    let html = this.escapeHtml(text);
    
    // Code blocks
    html = html.replace(/```(\w*)\n?([\s\S]*?)```/g, (match, lang, code) => {
      return `<pre><code class="lang-${lang}">${code.trim()}</code></pre>`;
    });
    
    // Inline code
    html = html.replace(/`([^`\n]+)`/g, '<code>$1</code>');
    
    // Bold
    html = html.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
    
    // Italic
    html = html.replace(/\*(.+?)\*/g, '<em>$1</em>');
    
    // Headers
    html = html.replace(/^### (.+)$/gm, '<h3>$1</h3>');
    html = html.replace(/^## (.+)$/gm, '<h2>$1</h2>');
    html = html.replace(/^# (.+)$/gm, '<h1>$1</h1>');
    
    // Blockquote
    html = html.replace(/^&gt; (.+)$/gm, '<blockquote>$1</blockquote>');
    
    // Lists
    html = html.replace(/^[\-\*] (.+)$/gm, '<li>$1</li>');
    html = html.replace(/(<li>.*<\/li>)/s, '<ul>$1</ul>');
    
    // Line breaks
    html = html.replace(/\n\n/g, '</p><p>');
    html = html.replace(/\n/g, '<br>');
    html = '<p>' + html + '</p>';
    
    // Clean up empty paragraphs
    html = html.replace(/<p><\/p>/g, '');
    html = html.replace(/<p><br><\/p>/g, '');
    
    return html;
  }

  // ===== API CALL =====
  async sendMessage() {
    const input = document.getElementById('messageInput');
    const content = input.value.trim();
    if (!content || this.state.isGenerating) return;

    const s = this.state.settings;
    if (!s.apiKey) {
      this.toast('لطفاً ابتدا API Key را در تنظیمات وارد کنید', 'error');
      this.openSettings();
      return;
    }

    // Create chat if none
    if (!this.getCurrentChat()) this.createChat();

    input.value = '';
    this.autoResize();
    this.updateSendButton();

    this.appendMessage('user', content);
    this.state.isGenerating = true;
    this.state.abortController = new AbortController();

    // Add typing indicator
    const chat = this.getCurrentChat();
    const messagesEl = document.getElementById('messages');
    const typingEl = document.createElement('div');
    typingEl.className = 'message assistant';
    typingEl.id = 'typingMsg';
    typingEl.innerHTML = `
      <div class="message-avatar">◉</div>
      <div class="message-content">
        <div class="message-bubble">
          <div class="typing-indicator"><span></span><span></span><span></span></div>
        </div>
      </div>
    `;
    messagesEl.appendChild(typingEl);
    this.scrollToBottom();

    try {
      const messages = this.buildApiMessages();
      const useStream = s.stream && s.apiUrl.includes('/chat/completions');

      if (useStream) {
        await this.streamResponse(messages);
      } else {
        await this.normalResponse(messages);
      }
    } catch (err) {
      if (err.name !== 'AbortError') {
        this.toast('خطا: ' + err.message, 'error');
        console.error(err);
      }
    } finally {
      document.getElementById('typingMsg')?.remove();
      this.state.isGenerating = false;
      this.state.abortController = null;
      this.updateSendButton();
    }
  }

  buildApiMessages() {
    const chat = this.getCurrentChat();
    const s = this.state.settings;
    const msgs = [];
    if (s.systemPrompt.trim()) {
      msgs.push({ role: 'system', content: s.systemPrompt });
    }
    chat.messages.forEach(m => msgs.push({ role: m.role, content: m.content }));
    return msgs;
  }

  async streamResponse(messages) {
    const s = this.state.settings;
    const url = s.apiUrl.replace(/\/$/, '') + '/chat/completions';

    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': 'Bearer ' + s.apiKey,
      },
      body: JSON.stringify({
        model: s.model,
        messages,
        temperature: s.temperature,
        max_tokens: s.maxTokens,
        stream: true,
      }),
      signal: this.state.abortController.signal,
    });

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`HTTP ${res.status}: ${errText.slice(0, 200)}`);
    }

    document.getElementById('typingMsg')?.remove();

    const chat = this.getCurrentChat();
    const msgIndex = chat.messages.length;
    chat.messages.push({ role: 'assistant', content: '', ts: Date.now() });
    
    const messagesEl = document.getElementById('messages');
    const msgEl = this.createMessageEl(chat.messages[msgIndex], msgIndex);
    messagesEl.appendChild(msgEl);
    const bubble = msgEl.querySelector('.message-bubble');

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let fullText = '';

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      
      const lines = buffer.split('\n');
      buffer = lines.pop();
      
      for (const line of lines) {
        if (!line.trim() || !line.startsWith('data: ')) continue;
        const data = line.slice(6).trim();
        if (data === '[DONE]') continue;
        try {
          const json = JSON.parse(data);
          const delta = json.choices?.[0]?.delta?.content || '';
          if (delta) {
            fullText += delta;
            bubble.innerHTML = this.renderMarkdown(fullText);
            if (this.state.settings.autoScroll) this.scrollToBottom();
          }
        } catch (e) { /* ignore malformed chunks */ }
      }
    }

    chat.messages[msgIndex].content = fullText;
    this.saveChats();
  }

  async normalResponse(messages) {
    const s = this.state.settings;
    const url = s.apiUrl.replace(/\/$/, '') + '/chat/completions';

    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': 'Bearer ' + s.apiKey,
      },
      body: JSON.stringify({
        model: s.model,
        messages,
        temperature: s.temperature,
        max_tokens: s.maxTokens,
        stream: false,
      }),
      signal: this.state.abortController.signal,
    });

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`HTTP ${res.status}: ${errText.slice(0, 200)}`);
    }

    const data = await res.json();
    const content = data.choices?.[0]?.message?.content || 'پاسخی دریافت نشد';
    document.getElementById('typingMsg')?.remove();
    this.appendMessage('assistant', content);
  }

  // ===== UI EVENTS =====
  bindEvents() {
    const $ = id => document.getElementById(id);

    // Sidebar
    $('menuBtn').onclick = () => this.openSidebar();
    $('closeSidebar').onclick = () => this.closeSidebar();
    $('overlay').onclick = () => this.closeSidebar();
    $('newChatBtn').onclick = () => { this.createChat(); this.closeSidebar(); };

    // Input
    const input = $('messageInput');
    input.addEventListener('input', () => {
      this.autoResize();
      this.updateSendButton();
      $('charCount').textContent = `${input.value.length} / 4000`;
    });
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        this.sendMessage();
      }
    });

    $('sendBtn').onclick = () => this.sendMessage();
    $('clearBtn').onclick = () => this.clearCurrentChat();

    // Suggestions
    document.querySelectorAll('.suggestion').forEach(btn => {
      btn.onclick = () => {
        input.value = btn.dataset.prompt;
        this.autoResize();
        this.updateSendButton();
        input.focus();
      };
    });

    // Voice
    $('voiceBtn').onclick = () => this.toggleVoice();

    // Settings
    $('settingsBtn').onclick = () => this.openSettings();
    $('closeSettings').onclick = () => this.closeSettings();
    $('settingsModal').onclick = (e) => {
      if (e.target.id === 'settingsModal') this.closeSettings();
    };
    $('saveSettings').onclick = () => this.saveSettingsFromForm();

    // Toggle API key visibility
    $('toggleApiKey').onclick = () => {
      const el = $('apiKey');
      el.type = el.type === 'password' ? 'text' : 'password';
    };

    // Sliders
    $('temperature').oninput = (e) => $('tempValue').textContent = e.target.value;
    $('maxTokens').oninput = (e) => $('maxTokensValue').textContent = e.target.value;

    // Presets
    document.querySelectorAll('.preset-btn').forEach(btn => {
      btn.onclick = () => this.applyPreset(btn.dataset.preset);
    });

    // Theme
    $('themeBtn').onclick = () => this.toggleTheme();

    // Export / Import
    $('exportData').onclick = () => this.exportData();
    $('importData').onclick = () => $('importFile').click();
    $('importFile').onchange = (e) => this.importData(e);
    $('clearAllData').onclick = () => this.clearAllData();

    // Scroll
    const container = $('chatContainer');
    container.addEventListener('scroll', () => {
      const atBottom = container.scrollHeight - container.scrollTop - container.clientHeight < 100;
      $('scrollBtn').classList.toggle('hidden', atBottom);
    });
    $('scrollBtn').onclick = () => this.scrollToBottom();

    // Global keys
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        this.closeSettings();
        this.closeSidebar();
      }
      if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
        e.preventDefault();
        this.createChat();
      }
    });
  }

  autoResize() {
    const el = document.getElementById('messageInput');
    el.style.height = 'auto';
    el.style.height = Math.min(el.scrollHeight, 150) + 'px';
  }

  updateSendButton() {
    const input = document.getElementById('messageInput');
    document.getElementById('sendBtn').disabled = !input.value.trim() || this.state.isGenerating;
  }

  openSidebar() {
    document.getElementById('sidebar').classList.add('open');
    document.getElementById('overlay').classList.add('show');
  }

  closeSidebar() {
    document.getElementById('sidebar').classList.remove('open');
    document.getElementById('overlay').classList.remove('show');
  }

  openSettings() {
    this.applySettings();
    document.getElementById('settingsModal').classList.remove('hidden');
  }

  closeSettings() {
    document.getElementById('settingsModal').classList.add('hidden');
  }

  saveSettingsFromForm() {
    const s = this.state.settings;
    s.apiUrl = document.getElementById('apiUrl').value.trim() || 'https://api.openai.com/v1';
    s.apiKey = document.getElementById('apiKey').value.trim();
    s.model = document.getElementById('modelName').value.trim() || 'gpt-4o-mini';
    s.systemPrompt = document.getElementById('systemPrompt').value;
    s.temperature = parseFloat(document.getElementById('temperature').value);
    s.maxTokens = parseInt(document.getElementById('maxTokens').value);
    s.fontSize = parseInt(document.getElementById('fontSize').value);
    s.stream = document.getElementById('streamEnabled').checked;
    s.autoScroll = document.getElementById('autoScroll').checked;
    
    this.saveSettings();
    this.applySettings();
    this.updateModelInfo();
    this.closeSettings();
    this.toast('تنظیمات ذخیره شد', 'success');
  }

  applyPreset(name) {
    const presets = {
      openai: { apiUrl: 'https://api.openai.com/v1', model: 'gpt-4o-mini' },
      groq: { apiUrl: 'https://api.groq.com/openai/v1', model: 'llama-3.3-70b-versatile' },
      openrouter: { apiUrl: 'https://openrouter.ai/api/v1', model: 'openai/gpt-4o-mini' },
      deepseek: { apiUrl: 'https://api.deepseek.com/v1', model: 'deepseek-chat' },
      custom: { apiUrl: '', model: '' },
    };
    const p = presets[name];
    if (!p) return;
    document.getElementById('apiUrl').value = p.apiUrl;
    document.getElementById('modelName').value = p.model;
    this.toast(`پیش‌فرض ${name} اعمال شد`, 'success');
  }

  toggleTheme() {
    this.state.settings.theme = this.state.settings.theme === 'dark' ? 'light' : 'dark';
    this.saveSettings();
    this.applySettings();
  }

  updateModelInfo() {
    const s = this.state.settings;
    document.getElementById('modelInfo').textContent = s.model ? `مدل: ${s.model}` : 'مدل: —';
    const dot = document.getElementById('statusDot');
    dot.classList.toggle('online', !!s.apiKey);
    dot.classList.toggle('offline', !s.apiKey);
  }

  checkOnlineStatus() {
    const dot = document.getElementById('statusDot');
    if (!navigator.onLine) {
      dot.classList.remove('online');
      dot.classList.add('offline');
    } else {
      this.updateModelInfo();
    }
  }

  scrollToBottom() {
    const c = document.getElementById('chatContainer');
    c.scrollTop = c.scrollHeight;
  }

  toast(msg, type = '') {
    const t = document.getElementById('toast');
    t.textContent = msg;
    t.className = 'toast' + (type ? ' ' + type : '');
    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => t.classList.add('hidden'), 3000);
  }

  // ===== VOICE =====
  toggleVoice() {
    if (!('webkitSpeechRecognition' in window) && !('SpeechRecognition' in window)) {
      this.toast('مرورگر شما از تشخیص گفتار پشتیبانی نمی‌کند', 'error');
      return;
    }
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (this.state.isRecording) {
      this.recognition?.stop();
      return;
    }
    this.recognition = new SR();
    this.recognition.lang = 'fa-IR';
    this.recognition.continuous = false;
    this.recognition.interimResults = false;

    this.recognition.onstart = () => {
      this.state.isRecording = true;
      document.getElementById('voiceBtn').classList.add('recording');
    };
    this.recognition.onresult = (e) => {
      const text = e.results[0][0].transcript;
      const input = document.getElementById('messageInput');
      input.value += text;
      this.autoResize();
      this.updateSendButton();
    };
    this.recognition.onerror = (e) => {
      this.toast('خطا در تشخیص گفتار: ' + e.error, 'error');
    };
    this.recognition.onend = () => {
      this.state.isRecording = false;
      document.getElementById('voiceBtn').classList.remove('recording');
    };
    this.recognition.start();
  }

  // ===== DATA MANAGEMENT =====
  exportData() {
    const data = {
      settings: this.state.settings,
      chats: this.state.chats,
      exportedAt: Date.now(),
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `jarvis-backup-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    this.toast('خروجی گرفته شد', 'success');
  }

  importData(e) {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const data = JSON.parse(ev.target.result);
        if (data.settings) {
          this.state.settings = { ...this.defaultSettings(), ...data.settings };
          this.saveSettings();
          this.applySettings();
        }
        if (data.chats) {
          this.state.chats = data.chats;
          this.saveChats();
          this.renderChatList();
          this.renderMessages();
        }
        this.updateModelInfo();
        this.toast('داده‌ها با موفقیت وارد شد', 'success');
      } catch {
        this.toast('فایل نامعتبر است', 'error');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  }

  clearAllData() {
    if (!confirm('آیا از پاک کردن همه داده‌ها (گفتگوها و تنظیمات) مطمئن هستید؟')) return;
    localStorage.removeItem('jarvis_chats');
    localStorage.removeItem('jarvis_settings');
    this.state.chats = [];
    this.state.currentChatId = null;
    this.state.settings = this.defaultSettings();
    this.applySettings();
    this.renderChatList();
    this.renderMessages();
    this.updateModelInfo();
    this.closeSettings();
    this.toast('همه داده‌ها پاک شد', 'success');
  }

  // ===== PWA =====
  registerServiceWorker() {
    if ('serviceWorker' in navigator) {
      window.addEventListener('load', () => {
        navigator.serviceWorker.register('sw.js')
          .then(() => console.log('SW registered'))
          .catch(err => console.log('SW error:', err));
      });
    }
  }
}

// Start
document.addEventListener('DOMContentLoaded', () => new JarvisApp());
