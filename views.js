(() => {
  'use strict';
  const selector = 'article,[data-testid="tweet"],[role="article"]';
  const cell = '[data-testid="cellInnerDiv"]';
  function owner(n) {return n?.closest(selector) ?? n?.closest(cell)}
  function actionBar(row) {
    const like=row.querySelector('[data-testid="like"],[data-testid="unlike"]');
    const native=like?.closest('[role="group"]');
    if (native) return native;
    // Media controls and polls may also be groups. Select the trailing engagement group.
    const groups=row.querySelectorAll('[role="group"][aria-label]');
    for (let i=groups.length-1;i>=0;i--) {
      const group=groups[i];
      if (owner(group)===row && group.querySelectorAll('button,[role="button"]').length>=3) return group;
    }
    return like?.parentElement?.parentElement;
  }
  const chart = '<svg width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M5 16V10M10 16V3M15 16V7"/></svg>';
  let minimal = false, external = false, finish, picking;
  const idFrom = link => link?.pathname?.match(/^\/(?:\w+|i\/web)\/status\/(\d{2,20})(?:\/|$)/)?.[1];
  function identity(row) {
    // Use the post's own permalink. The entire row can itself have role=link.
    for (const link of row.querySelectorAll('a[href*="/status/"]')) {
      if (owner(link) !== row || !idFrom(link)) continue;
      const quote = link.closest('div[role="link"]');
      if (quote && quote !== row && row.contains(quote) && !quote.querySelector('[data-testid="like"],[data-testid="unlike"]')) continue;
      if (link.closest('[data-testid="tweetText"]')) continue;
      if (link.querySelector('time') || /\/status\/\d+\/?$/.test(link.pathname) || link.pathname.endsWith('/analytics'))
        return {id:idFrom(link), link};
    }
  }
  const number = str => {
    if (!str || !/^\d{1,16}$/.test(str)) return;
    const n = Number(str);
    if (Number.isSafeInteger(n)) return n;
  };
  function local(row,id) {
    row.removeAttribute('data-xviews-result');
    row.setAttribute('data-xviews-id',id);
    try {
      row.dispatchEvent(new Event('xviews-read-v1',{bubbles:true}));
      const n = number(row.getAttribute('data-xviews-result'));
      if (n !== undefined) return n;
    } finally {
      row.removeAttribute('data-xviews-id');
      row.removeAttribute('data-xviews-result');
    }
    for (const a of row.querySelectorAll('a[href*="/analytics"]')) {
      if (idFrom(a)!==id) continue;
      for (const label of [a.getAttribute('aria-label'),a.textContent]) {
        const match = label?.trim().match(/^(\d{1,3}(?:,\d{3})+|\d+)\s*(?:views?\b|次?浏览(?:量)?|次?查看|次?觀看|次?瀏覽|$)/i);
        if (match) return number(match[1].replaceAll(',',''));
      }
    }
  }
  function isDark(){
    const [r,g,b] = getComputedStyle(document.body).backgroundColor.match(/\d+/g)?.map(Number) ?? [];
    return (r+g+b)/3 < 125;
  }
  function root(name, parent) {
    const host = document.createElement('xviews-'+name);
    host.style.cssText = 'all:initial;flex:none;display:block;line-height:0;position:relative;z-index:1;pointer-events:auto';
    const shadow = host.attachShadow({mode:'open'});
    parent.append(host);
    return shadow;
  }
  const common = `
    *{box-sizing:border-box;font-family:"SF Pro Display","PingFang SC","Microsoft YaHei",sans-serif}
    .dark{--ink:#fff;--glass:#242629f7;--dim:#b9bdc3;--line:#ffffff20;--blue:#64b1ff}
    button{cursor:pointer;border:none;padding:0;color:inherit;background:none;font-size:14px}
    button:hover{filter:brightness(.94)}button:focus-visible{outline:2px solid #168cff;outline-offset:3px}
    button:disabled{opacity:.6;cursor:wait}
    .inline{display:flex;align-items:center;gap:5px}
    [hidden]{display:none!important}`;
  function excerpt(row) {
    const text = row.querySelector('[data-testid="tweetText"]')?.textContent || [...row.querySelectorAll('[dir="auto"],[lang]')].find(n=>!n.closest('a,button,[role="group"]') && n.textContent.trim().length>=10)?.textContent;
    return text?.trim().slice(0,120);
  }
  function show(row) {
    const target = identity(row);
    if (!target) return;
    finish?.();
    const {id,link} = target, value = local(row,id);
    const handle = link.pathname.split('/')[1];
    const author = [...row.querySelectorAll('a[href]')].find(a=>a.pathname==='/'+handle && a.textContent.trim() && !a.textContent.startsWith('@'));
    const name = (row.querySelector('[data-testid="User-Name"] span') ?? author)?.textContent.trim().slice(0,36);
    const label = handle === 'i' ? 'X' : '@'+handle;
    const summary = excerpt(row);
    const ui = root('modal',document.body);
    ui.innerHTML = `<style>${common}
      dialog{--ink:#17191d;--glass:#f7f8faf5;--dim:#606772;--line:#14223818;--blue:#0068d9;
        color:var(--ink);line-height:1.5;padding:22px 24px 24px;width:min(364px,92vw);
        border:1px solid #ffffff55;border-radius:30px;background:var(--glass);
        box-shadow:0 10px 26px #06162d52,0 4px 12px #07132812;margin:auto;text-align:left}
      dialog::backdrop{background:transparent}
      @media(prefers-reduced-motion:no-preference){dialog[open]{animation:appear .17s ease-out}}
      @keyframes appear{from{opacity:.6}}
      header{display:flex;gap:9px;align-items:center;font-size:15px}
      #avatar,#close{background:var(--line);color:var(--dim);width:34px;height:34px;display:grid;place-items:center;flex:none;border-radius:50%}
      #avatar{color:var(--blue);font-weight:600;background:#168cff1c}
      #close{margin-left:auto;font-size:22px;line-height:1}
      b,small,p{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      p{margin:10px 0 0;font-size:14px;color:var(--dim)}
      small,#source{font-size:13px;color:var(--dim)}
      section{text-align:center;margin:21px 0 22px;padding-top:22px;border-top:1px solid var(--line)}
      .inline{justify-content:center;color:var(--blue);font-size:14px;font-weight:600}
      output{display:block;font-size:clamp(34px,12vw,52px);letter-spacing:-.04em;line-height:1.22;font-weight:650;
        margin:6px 0;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}
      output.short{font-size:27px;margin:14px 0}
      #done{width:100%;border-radius:24px;padding:12px;font-size:16px;font-weight:600;background:#006fe8;color:white}
      #extra{display:flex;justify-content:center;gap:14px;margin-top:14px;flex-wrap:wrap}
      a,#query{color:var(--blue);font-size:13px;text-decoration:none}
      a:hover,#query:hover{text-decoration:underline}
      #notice{color:var(--dim);margin-top:9px;font-size:12px}
    </style><dialog aria-labelledby="title" aria-describedby="summary count source" autofocus>
    <header><span id="avatar"></span><b></b><small></small><button id="close" aria-label="关闭">×</button></header>
    <p id="summary" dir="auto"></p><section aria-live="polite">
    <div class="inline" id="title">${chart}帖子浏览量</div>
    <output id="count"></output><div id="source"></div>
    <div id="extra"><a id="original">打开原帖</a><button id="query">用 FxEmbed 查询</button></div>
    <div id="notice"></div></section><button id="done">完成</button></dialog>`;
    const $ = s=>ui.querySelector(s), dialog = $('dialog'), query = $('#query');
    dialog.classList.toggle('dark',isDark());
    $('#avatar').textContent = (name || handle).slice(0,1).toUpperCase();
    $('b').textContent = name || label;
    $('small').textContent = name ? label : '';
    $('#summary').textContent = summary || '帖子 '+id;
    $('#original').href = 'https://x.com/'+(handle==='i'?'i/web':handle)+'/status/'+id;
    $('#original').hidden = idFrom(location) === id;
    $('#notice').textContent = external ? '仅查询公开帖，点击后会向第三方发送帖子 ID' : '可在插件菜单中启用第三方查询';
    query.hidden = !external;
    function display(n,source) {
      const present = Number.isSafeInteger(n);
      const text = present ? n.toLocaleString('en-US') : '暂无数据';
      $('#count').textContent = text;
      $('#count').classList.toggle('short', !present || text.length>10);
      $('#source').textContent = source;
      $('#extra').hidden = present || (query.hidden && $('#original').hidden);
      $('#notice').hidden = present;
    }
    display(value, value === undefined ? '当前页面暂无计数，可刷新或打开原帖' : '来自 X 当前页面 · 非实时更新');
    let active;
    function stop() {
      if (!active) return;
      clearTimeout(active.timer);
      active.controller.abort();
      active = null;
    }
    query.onclick = async e => {
      if (!e.isTrusted || !external || active) return;
      query.disabled = true;
      $('#source').textContent = '正在查询公开帖子…';
      const controller = new AbortController();
      active = {controller,timer:setTimeout(()=>controller.abort(),10000)};
      const reply = await xViewsLookup.one(id,controller.signal);
      if (!active) return;
      stop();
      query.disabled = false;
      if (reply.error) display(undefined,reply.error);
      else display(reply.value, reply.cached ? '来自 FxEmbed · 5 分钟内缓存' : '来自 FxEmbed · 数据可能有延迟');
    };
    const cleanup = () => {
      stop();
      window.removeEventListener('pagehide',cleanup);
      dialog.onclose = null;
      if (dialog.open) dialog.close();
      ui.host.remove();
      if (finish === cleanup) finish = undefined;
    };
    finish = cleanup;
    window.addEventListener('pagehide',cleanup,{once:true});
    $('#done').onclick = $('#close').onclick = dialog.onclose = cleanup;
    dialog.onclick = e => {
      const box = dialog.getBoundingClientRect();
      if (e.target===dialog && (e.clientX<box.left || e.clientX>box.right || e.clientY<box.top || e.clientY>box.bottom)) cleanup();
    };
    dialog.showModal();
  }
  // Keep only rows close to the screen active. Offscreen rows retain no counters.
  const visible = new Set(), pending = new Set();
  let frame = 0, running = false;
  const marker = 'xviews-count';
  const format = new Intl.NumberFormat('en-US');
  const locale = document.documentElement.lang || navigator.language;
  const chinese = /^zh/i.test(locale);
  function compact(n) {
    const units = chinese ? [[1e8,'亿'],[1e4,'万']] : [[1e9,'B'],[1e6,'M'],[1e3,'K']];
    for (const [step,unit] of units) if (n >= step)
      return (Math.floor(n * 10 / step)/10).toString()+unit;
    return format.format(n);
  }
  function schedule(row) {
    if (!running || !visible.has(row)) return;
    pending.add(row);
    if (!frame) frame = requestAnimationFrame(flush);
  }
  function refresh() { for (const row of visible) schedule(row) }
  function flush() {
    frame=0;
    if (!running) return;
    const records=[];
    for (const row of pending) {
      if (!row.isConnected || !visible.has(row)) continue;
      const bar=actionBar(row), target=bar && owner(bar)===row && identity(row);
      const prev=badge(row);
      if (!target || bar.querySelector('a[href$="/analytics"]')) {
        prev?.remove();
        continue;
      }
      const {id}=target;
      if (prev && (prev.dataset.id!==id || prev.parentNode!==bar)) prev.remove();
      const count=local(row,id);
      const old=prev?.isConnected ? prev : null;
      if (old && (count===undefined || old.dataset.value===String(count))) continue;
      const buttons=bar.querySelectorAll('button,[role="button"]');
      const like=bar.querySelector('[data-testid="like"],[data-testid="unlike"]') ||
        [...buttons].find(b=>/(?:点赞|取消喜欢|喜歡|いいね|\b(?:un)?like\b)/i.test(b.getAttribute('aria-label')||'')) ||
        buttons[2];
      let slot=like;
      while (slot && slot.parentElement!==bar) slot=slot.parentElement;
      const next=slot?.nextElementSibling || null;
      const style=like && getComputedStyle(like);
      const color=style?.color;
      const reference=bar.querySelector('button[aria-label], [data-testid="reply"]');
      const normal=reference && getComputedStyle(reference).color;
      records.push({bar,id,count,old,next,color:normal||color,font:style?.fontFamily});
    }
    pending.clear();
    for (const {bar,id,count,old,next,color,font} of records) {
      const el=old || document.createElement(marker);
      if (!old) {
        el.dataset.id=id;
        el.setAttribute('role','img');
        el.style.cssText='display:inline-flex;position:relative;z-index:1;align-items:center;justify-content:flex-start;gap:4px;flex:0 0 auto;white-space:nowrap;line-height:1.25;font-size:13px;font-weight:400;direction:ltr;align-self:center;cursor:default;pointer-events:auto';
        el.style.color=color || 'inherit';
        if(font) el.style.fontFamily=font;
        el.innerHTML='<svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 21V10M9.3 21V3M14.7 21V13M20 21V7"/></svg><span></span>';
      }
      const known=Number.isSafeInteger(count);
      el.dataset.value=String(count);
      el.lastElementChild.textContent=known ? compact(count) : '—';
      const label=known ? format.format(count)+' 次浏览' : '暂无浏览量数据';
      el.title=label;
      el.setAttribute('aria-label',label);
      if (!old) bar.insertBefore(el,next);
    }
  }
  // X wraps an article in a second role=article. Only its own row can
  // update or remove a badge, including when a quoted post is present.
  function badge(row) {
    const el=row.querySelector(marker);
    if (!el || owner(el)===row) return el;
    return [...row.querySelectorAll(marker)].find(item=>owner(item)===row);
  }
  function release(row) {
    visible.delete(row);
    pending.delete(row);
    badge(row)?.remove();
  }
  const inView=new IntersectionObserver(entries=>{
    if (!running) return;
    for (const {target:row,isIntersecting} of entries) {
      if (!isIntersecting || !row.isConnected) {release(row);continue}
      visible.add(row);
      schedule(row);
    }
  }, {rootMargin:'360px 0px'});
  function watch(row) { if (row.isConnected) inView.observe(row) }
  function forget(row) {
    if (!row.isConnected) { inView.unobserve(row); release(row) }
  }
  function walk(node,callback) {
    if (node.nodeType!==1 || node.localName===marker) return;
    if (node.matches(selector)) callback(node);
    if (node.childElementCount) node.querySelectorAll(selector).forEach(callback);
  }
  const changes=new MutationObserver(records=>{
    if (!running) return;
    for(const m of records) {
      if (m.target.closest(marker)) continue;
      const row=owner(m.target);
      if (m.type==='attributes') {
        if (row && m.target.localName==='a') schedule(row);
        continue;
      }
      if (m.addedNodes.length===1 && m.addedNodes[0].localName===marker) continue;
      for (const node of m.removedNodes) walk(node,forget);
      for (const node of m.addedNodes) walk(node,watch);
      if (row && (m.addedNodes[0]?.nodeType===1 || m.removedNodes[0]?.nodeType===1)) schedule(row);
    }
  });
  function sync() {
    const enabled=!document.hidden && !minimal;
    if (running===enabled) return;
    running=enabled;
    if (enabled) {
      changes.observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['href']});
      document.querySelectorAll(selector).forEach(watch);
      document.addEventListener('xviews-ready-v2',refresh);
    } else {
      changes.disconnect();
      inView.disconnect();
      document.removeEventListener('xviews-ready-v2',refresh);
      cancelAnimationFrame(frame);
      frame=0;
      for (const row of visible) release(row);
      pending.clear();
    }
  }
  function pick() {
    finish?.(); picking?.();
    const seen = new Set();
    const rows = [...document.querySelectorAll(selector)].filter(row=>{
      if (!row) return false;
      const rect=row.getBoundingClientRect();
      if (rect.top>=innerHeight || rect.bottom<=0 || rect.width<80 || rect.height<24) return false;
      const id=identity(row)?.id;
      if (!id || seen.has(id) || !actionBar(row)) return false;
      seen.add(id);
      return true;
    }).slice(0,8);
    const detail = rows.find(row=>identity(row).id===idFrom(location));
    if (detail) return show(detail);
    const ui = root('picker',document.body);
    ui.innerHTML=`<style>${common}
      dialog{width:min(380px,92vw);max-height:76vh;padding:20px;border:0;background:var(--glass,#f7f8fa);color:var(--ink,#17191d);border-radius:24px;box-shadow:0 18px 60px #0003;margin:auto;font-size:16px;line-height:1.5}
      dialog::backdrop{background:transparent}
      header{display:flex;justify-content:space-between;margin-bottom:12px}header button{color:var(--blue,#0068d9)}
      section button{width:100%;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;text-align:left;border-top:1px solid #8795a333;padding:15px 0}
      section button:hover{color:var(--blue,#0068d9)}
    </style><dialog aria-label="选择帖子" autofocus><header><b>选择当前屏幕上的帖子</b><button>取消</button></header><section></section></dialog>`;
    const d=ui.querySelector('dialog'), list=ui.querySelector('section');
    d.classList.toggle('dark',isDark());
    const end=()=>{d.onclose=null;d.close();ui.host.remove();picking=undefined;window.removeEventListener('pagehide',end)};
    picking=end;
    window.addEventListener('pagehide',end,{once:true});
    ui.querySelector('button').onclick=d.onclose=end;
    if (!rows.length) list.textContent='当前未找到帖子，请滚动到正文或刷新页面。';
    for(const row of rows) {
      const {id,link}=identity(row), b=document.createElement('button');
      b.textContent='@'+link.pathname.split('/')[1]+'  ·  '+(excerpt(row)?.slice(0,65)||id);
      b.onclick=()=>{end();if(row.isConnected && identity(row)?.id===id) show(row);else pick()};
      list.append(b);
    }
    d.showModal();
  }
  function apply(settings) {
    minimal=!!settings.minimal;
    external=!!settings.external;
    if (!external) xViewsLookup.clear();
    sync();
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {picking?.();finish?.()}
    sync();
  });
  chrome.storage.local.get(['minimal','external']).then(apply);
  chrome.storage.onChanged.addListener((changes,area)=>{
    if (area !== 'local') return;
    if (changes.external) finish?.();
    apply({minimal:changes.minimal?.newValue ?? minimal,external:changes.external?.newValue ?? external});
  });
  chrome.runtime.onMessage.addListener((msg,sender,reply)=>{
    if (msg==='pick') {pick(); reply(true)}
  });
})();

