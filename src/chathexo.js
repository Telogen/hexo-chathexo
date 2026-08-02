(() => {
  const getMeta = (name, fallback = '') => document.querySelector(`meta[name="${name}"]`)?.content || fallback;
  const api = getMeta('chathexo-api', '/chathexo-api/chat');
  const title = getMeta('chathexo-title', '博客问答');
  const subtitle = getMeta('chathexo-subtitle', '基于博客知识库的 AI 助手');

  let threadId = null;

  // 引入 marked.js 用于 Markdown 渲染，使用多个 CDN 备用
  function loadMarked() {
    const cdns = [
      'https://cdn.bootcdn.net/ajax/libs/marked/11.1.1/marked.min.js',
      'https://unpkg.com/marked@11.1.1/marked.min.js',
      'https://cdn.jsdelivr.net/npm/marked@11.1.1/marked.min.js'
    ];
    
    let currentIndex = 0;
    
    function tryLoad() {
      if (currentIndex >= cdns.length) {
        console.warn('所有 marked.js CDN 都加载失败，将使用简单文本渲染');
        return;
      }
      
      const script = document.createElement('script');
      script.src = cdns[currentIndex];
      script.onload = () => {
        console.log('marked.js 加载成功:', cdns[currentIndex]);
      };
      script.onerror = () => {
        console.warn('marked.js 加载失败:', cdns[currentIndex]);
        currentIndex++;
        tryLoad();
      };
      document.head.appendChild(script);
    }
    
    tryLoad();
  }
  
  loadMarked();

  // 生成唯一的 thread_id
  function generateThreadId() {
    return 'thread_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9);
  }


  // Markdown 渲染函数
  function renderMarkdown(text) {
    if (!text) return '';

    // 使用 marked.js 渲染 markdown
    if (typeof marked !== 'undefined') {
      marked.setOptions({
        breaks: true,  // 支持换行
        gfm: true      // 启用 GitHub Flavored Markdown
      });
      return marked.parse(text);
    }

    // 降级处理：如果 marked 未加载，简单转换换行
    return text.replace(/\n/g, '<br>');
  }

  async function boot() {
    if (document.getElementById('chathexo-toggle')) return;


    const button = document.createElement('button');
    button.id = 'chathexo-toggle';
    button.textContent = title;

    const panel = document.createElement('section');
    panel.id = 'chathexo-panel';
    panel.innerHTML = `
      <div class="chathexo-header">
        <div>
          <div class="chathexo-title">${title}</div>
          <div class="chathexo-subtitle">${subtitle}</div>
        </div>
        <button class="chathexo-close" aria-label="关闭">×</button>
      </div>
      <div id="chathexo-messages"></div>
      <div class="chathexo-suggestions">
        <button class="chathexo-chip" data-q="帮我总结最近更新的博客">最近更新</button>
        <button class="chathexo-chip" data-q="OpenClaw 是什么">OpenClaw 是什么</button>
        <button class="chathexo-chip" data-q="有哪些关于 LLM 的文章">LLM 相关文章</button>
      </div>
      <form class="chathexo-form">
        <textarea placeholder="输入问题"></textarea>
        <div class="chathexo-actions">
          <button class="chathexo-send" type="submit">发送</button>
        </div>
      </form>`;

    document.body.appendChild(button);
    document.body.appendChild(panel);

    const messages = panel.querySelector('#chathexo-messages');
    const textarea = panel.querySelector('textarea');
    const form = panel.querySelector('form');

    const addMsg = (role, text, meta) => {
      const div = document.createElement('div');
      div.className = `chathexo-msg ${role}`;
      
      // 如果是 bot 消息，使用 Markdown 渲染
      if (role === 'bot') {
        div.innerHTML = renderMarkdown(text);
      } else {
        div.textContent = text;
      }
      
      if (meta) {
        const metaEl = document.createElement('span');
        metaEl.className = 'meta';
        metaEl.textContent = meta;
        div.appendChild(metaEl);
      }
      messages.appendChild(div);
      messages.scrollTop = messages.scrollHeight;
      return div;
    };

    const addToolCalls = (toolCalls) => {
      if (!toolCalls || toolCalls.length === 0) return;
      
      const div = document.createElement('div');
      div.className = 'chathexo-msg bot tool-calls';
      
      const header = document.createElement('div');
      header.className = 'tool-calls-header';
      header.innerHTML = '🔧 工具调用记录 <span class="toggle-icon">▼</span>';
      header.style.cursor = 'pointer';
      header.style.userSelect = 'none';
      div.appendChild(header);
      
      const content = document.createElement('div');
      content.className = 'tool-calls-content';
      content.style.display = 'none'; // 默认折叠
      
      toolCalls.forEach((call) => {
        const callDiv = document.createElement('div');
        callDiv.className = 'tool-call-item';
        
        // 获取当前时间
        const now = new Date();
        const timeStr = now.toTimeString().slice(0, 8); // HH:MM:SS
        
        // 格式化参数
        const argsStr = call.args && Object.keys(call.args).length > 0 
          ? JSON.stringify(call.args).slice(1, -1) // 去掉外层的 {}
          : '';
        
        const callText = document.createElement('div');
        callText.className = 'tool-call-text';
        callText.textContent = `${timeStr} ${call.name}(${argsStr})`;
        callDiv.appendChild(callText);
        
        // 添加工具返回结果（如果有）
        if (call.result) {
          const resultDiv = document.createElement('div');
          resultDiv.className = 'tool-call-result';
          resultDiv.textContent = call.result;
          callDiv.appendChild(resultDiv);
        }
        
        content.appendChild(callDiv);
      });
      
      div.appendChild(content);
      
      // 点击标题切换展开/折叠
      header.addEventListener('click', () => {
        const isHidden = content.style.display === 'none';
        content.style.display = isHidden ? 'block' : 'none';
        header.querySelector('.toggle-icon').textContent = isHidden ? '▲' : '▼';
      });
      
      messages.appendChild(div);
      messages.scrollTop = messages.scrollHeight;
    };


    addMsg('bot', '你好！我是小小毛，田小毛博客的知识助手。有什么想了解的博客内容吗？');

    // 初始化 thread_id
    if (!threadId) {
      threadId = generateThreadId();
    }

    async function sendQuery(query) {
      const q = query.trim();
      if (!q) return;
      addMsg('user', q);
      textarea.value = '';
      let loading = addMsg('bot', '思考中...');

      try {
        const res = await fetch(api, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ 
            query: q, 
            thread_id: threadId,
          })
        });
        if (!res.ok) {
          loading.remove();
          addMsg('bot', `后端服务暂时不可用，请稍后再试。（${res.status} ${res.statusText}）`);
          return;
        }
        const data = await res.json();
        loading.remove();
        
        // 构建元信息（放在最前面）
        const metaParts = [];
        if (data.mode) metaParts.push(`模式: ${data.mode}`);
        if (data.tool_calls?.length) metaParts.push(`使用了 ${data.tool_calls.length} 个工具`);
        const metaText = metaParts.join(' · ');
        
        // 显示工具调用信息
        if (data.tool_calls && data.tool_calls.length > 0) {
          addToolCalls(data.tool_calls);
        }
        
        // 显示最终回答（元信息在前）
        const answerDiv = document.createElement('div');
        answerDiv.className = 'chathexo-msg bot';
        
        if (metaText) {
          const metaEl = document.createElement('span');
          metaEl.className = 'meta';
          metaEl.textContent = metaText;
          answerDiv.appendChild(metaEl);
        }
        
        // 使用 Markdown 渲染回答内容
        const answerContent = document.createElement('div');
        answerContent.innerHTML = renderMarkdown(data.answer || '没有拿到回答。');
        answerDiv.appendChild(answerContent);
        
        messages.appendChild(answerDiv);
        messages.scrollTop = messages.scrollHeight;
      } catch (err) {
        loading.remove();
        addMsg('bot', `后端服务暂时不可用，请稍后再试。（${err.message}）`);
      }
    }

    button.addEventListener('click', () => panel.classList.toggle('open'));
    panel.querySelector('.chathexo-close').addEventListener('click', () => panel.classList.remove('open'));
    panel.querySelectorAll('.chathexo-chip').forEach(chip => chip.addEventListener('click', () => sendQuery(chip.dataset.q || '')));

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      sendQuery(textarea.value);
    });

    textarea.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') form.requestSubmit();
    });
  }

  function reportVisit() {
    const visitApi = api.replace(/\/chat$/, '/visit');
    fetch(visitApi, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pageUrl: window.location.href })
    }).catch(() => {});
  }

  const mount = () => { reportVisit(); boot(); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount, { once: true });
  else mount();
  document.addEventListener('pjax:complete', mount);
})();
