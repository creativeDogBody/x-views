const minimal = document.querySelector('#minimal'), external = document.querySelector('#external');
const pick = document.querySelector('#pick'), state = document.querySelector('#state');
const form = document.querySelector('form'), url = document.querySelector('#url');
const result = document.querySelector('#result'), submit = document.querySelector('#submit');
let pending;
chrome.storage.local.get(['minimal','external']).then(settings=>{
  minimal.checked = !!settings.minimal;
  external.checked = !!settings.external;
  form.hidden = !external.checked;
});
minimal.onchange = () => chrome.storage.local.set({minimal:minimal.checked});
external.onchange = async () => {
  cancel();
  form.hidden = !external.checked;
  url.value = '';
  xViewsLookup.clear();
  await chrome.storage.local.set({external:external.checked});
  state.textContent = '';
};
pick.onclick = async () => {
  try {
    const [tab] = await chrome.tabs.query({active:true,currentWindow:true});
    if (await chrome.tabs.sendMessage(tab.id,'pick',{frameId:0})) window.close();
  } catch { state.textContent='请打开 x.com。首次安装后请刷新已有的 X 标签页。' }
};
function cancel() {
  if (pending) {
    clearTimeout(pending.timer);
    pending.controller.abort();
    pending = null;
  }
  result.textContent = '';
  submit.disabled = false;
}
url.oninput = cancel;
window.addEventListener('pagehide', cancel);
form.onsubmit = async event => {
  event.preventDefault();
  if (!external.checked || pending) return;
  const id = url.value.trim().match(/^https:\/\/(?:www\.)?(?:x|twitter)\.com\/(?:\w+|i\/web)\/status\/(\d{2,20})(?:[/?#]|$)/i)?.[1];
  if (!id) {result.textContent='请输入完整的 X 帖子链接。';return}
  const controller = new AbortController();
  pending = {controller,timer:setTimeout(()=>controller.abort(),10000)};
  submit.disabled = true;
  result.textContent = '正在查询…';
  const reply = await xViewsLookup.one(id,controller.signal);
  if (pending?.controller !== controller) return;
  cancel();
  if (reply.error) {result.textContent = reply.error;return}
  const number = document.createElement('strong');
  number.textContent = reply.value.toLocaleString('en-US');
  result.append(number,reply.cached?'次浏览 · FxEmbed 缓存':'次浏览 · 来自 FxEmbed');
};
