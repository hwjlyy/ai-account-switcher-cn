(function () {
  'use strict';
  var Core = window.AccountCore;
  var STORAGE_KEY = 'ai-account-switcher-cn-accounts';
  var accounts = [];
  var editingId = null;

  function $(id) { return document.getElementById(id); }
  function platformOf(id) { return Core.PLATFORMS.find(function (p) { return p.id === id; }) || Core.PLATFORMS[0]; }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function toast(msg) {
    var t = $('toast');
    t.textContent = msg; t.hidden = false;
    setTimeout(function () { t.hidden = true; }, 2600);
  }
  function save() {
    try { localStorage.setItem(STORAGE_KEY, Core.serialize(accounts)); } catch (e) {}
  }
  function load() {
    try {
      var saved = localStorage.getItem(STORAGE_KEY);
      if (saved) accounts = Core.parseImport(saved);
    } catch (e) { accounts = []; }
    if (!accounts.length) {
      accounts = [
        { id: 'demo-1', platform: 'antigravity', label: '示例主力号 user@example.com', plan: 'Pro', note: '示例档案，可删除', status: 'available', resetAt: null, current: true },
        { id: 'demo-2', platform: 'antigravity', label: '示例备用号 backup@example.com', plan: 'Free', note: '', status: 'cooling', resetAt: Date.now() + 5 * 3600000, current: false },
        { id: 'demo-3', platform: 'cursor', label: '示例账号 dev@example.com', plan: 'Pro', note: '', status: 'available', resetAt: null, current: true }
      ];
    }
  }

  function renderStats(now) {
    var s = Core.stats(accounts, now);
    $('stats').innerHTML =
      '<div class="stat"><span>账号档案</span><strong>' + s.total + '</strong></div>' +
      '<div class="stat"><span>现在可用</span><strong>' + s.available + '</strong></div>' +
      '<div class="stat"><span>冷却中</span><strong>' + s.cooling + '</strong></div>' +
      '<div class="stat"><span>停用</span><strong>' + s.disabled + '</strong></div>';
  }

  function accountCard(a, now) {
    var st = Core.effectiveStatus(a, now);
    var meta = [];
    if (a.plan) meta.push('套餐：' + esc(a.plan));
    if (st === 'cooling' && a.resetAt) meta.push('⏳ ' + Core.countdownText(a.resetAt, now) +
      '（' + new Date(a.resetAt).toLocaleString('zh-CN') + '）');
    if (a.note) meta.push(esc(a.note));
    return '<article class="account' + (a.current ? ' current' : '') + '" data-id="' + a.id + '">' +
      '<div class="top"><span class="label">' + esc(a.label) + '</span>' +
      '<span class="badge ' + st + '">' + Core.STATUS_LABELS[st] + '</span>' +
      (a.current ? '<span class="badge currentBadge">当前使用</span>' : '') + '</div>' +
      '<div class="meta">' + (meta.join('<br>') || '暂无备注') + '</div>' +
      '<div class="actions">' +
      '<button type="button" data-act="switch">🔄 一键切换</button>' +
      '<button type="button" data-act="cool">设为冷却</button>' +
      '<button type="button" data-act="available">设为可用</button>' +
      '<button type="button" data-act="edit">编辑</button>' +
      '<button type="button" data-act="delete">删除</button>' +
      '</div></article>';
  }

  function render() {
    var now = Date.now();
    renderStats(now);
    var filtered = Core.filterAccounts(accounts, {
      keyword: $('search').value,
      platform: $('platformFilter').value,
      status: $('statusFilter').value
    }, now);
    $('empty').hidden = filtered.length > 0;
    $('list').innerHTML = Core.PLATFORMS.map(function (p) {
      var group = filtered.filter(function (a) { return a.platform === p.id; });
      if (!group.length) return '';
      var avail = group.filter(function (a) { return Core.effectiveStatus(a, now) === 'available'; }).length;
      return '<section class="platformGroup"><h2>' + esc(p.name) +
        ' <small>' + group.length + ' 个档案 · ' + avail + ' 个可用</small></h2>' +
        '<div class="accounts">' + group.map(function (a) { return accountCard(a, now); }).join('') + '</div></section>';
    }).join('');
  }

  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text).catch(function () { fallbackCopy(text); });
    }
    fallbackCopy(text);
    return Promise.resolve();
  }
  function fallbackCopy(text) {
    var ta = document.createElement('textarea');
    ta.value = text; document.body.appendChild(ta);
    ta.select(); try { document.execCommand('copy'); } catch (e) {}
    ta.remove();
  }

  /* 一键切换流程：标记为当前 + 复制账号备注 + 打开官方登录页 + 给步骤指引 */
  function switchTo(a) {
    accounts = Core.markCurrent(accounts, a.id);
    save(); render();
    copyText(a.label);
    var p = platformOf(a.platform);
    window.open(p.loginUrl, '_blank', 'noopener');
    toast('已标记「' + a.label + '」为当前，备注已复制。下一步：' + p.note);
  }

  $('list').addEventListener('click', function (e) {
    var btn = e.target.closest('[data-act]');
    if (!btn) return;
    var card = e.target.closest('[data-id]');
    var a = accounts.find(function (x) { return x.id === card.getAttribute('data-id'); });
    if (!a) return;
    var act = btn.getAttribute('data-act');
    if (act === 'switch') switchTo(a);
    else if (act === 'cool') {
      var hours = window.prompt('冷却几小时后恢复？（填数字，如 5）', '5');
      var h = parseFloat(hours);
      if (isFinite(h) && h > 0) {
        a.status = 'cooling'; a.resetAt = Date.now() + h * 3600000;
        save(); render(); toast('已设为冷却，' + Core.countdownText(a.resetAt, Date.now()));
      }
    } else if (act === 'available') {
      a.status = 'available'; a.resetAt = null; save(); render();
    } else if (act === 'edit') {
      openForm(a);
    } else if (act === 'delete') {
      if (window.confirm('删除档案「' + a.label + '」？')) {
        accounts = accounts.filter(function (x) { return x.id !== a.id; });
        save(); render();
      }
    }
  });

  function openForm(a) {
    editingId = a ? a.id : null;
    $('fPlatform').value = a ? a.platform : 'antigravity';
    $('fLabel').value = a ? a.label : '';
    $('fPlan').value = a ? a.plan : '';
    $('fStatus').value = a ? a.status : 'available';
    $('fNote').value = a ? a.note : '';
    $('fResetAt').value = a && a.resetAt ? new Date(a.resetAt - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16) : '';
    $('accountForm').hidden = false;
    $('fLabel').focus();
  }
  $('addBtn').addEventListener('click', function () { openForm(null); });
  $('cancelBtn').addEventListener('click', function () { $('accountForm').hidden = true; editingId = null; });
  $('accountForm').addEventListener('submit', function (e) {
    e.preventDefault();
    var resetVal = $('fResetAt').value;
    var data = Core.sanitizeAccount({
      id: editingId || 'acc-' + Date.now(),
      platform: $('fPlatform').value,
      label: $('fLabel').value,
      plan: $('fPlan').value,
      status: $('fStatus').value,
      note: $('fNote').value,
      resetAt: resetVal ? new Date(resetVal).getTime() : null,
      current: editingId ? (accounts.find(function (x) { return x.id === editingId; }) || {}).current : false
    }, 'acc-' + Date.now());
    if (!data) { toast('账号备注不能为空'); return; }
    if (editingId) accounts = accounts.map(function (x) { return x.id === editingId ? data : x; });
    else accounts.push(data);
    editingId = null;
    $('accountForm').hidden = true;
    save(); render(); toast('已保存');
  });

  ['search', 'platformFilter', 'statusFilter'].forEach(function (id) {
    $(id).addEventListener('input', render);
    $(id).addEventListener('change', render);
  });

  $('exportBtn').addEventListener('click', function () {
    var blob = new Blob([Core.serialize(accounts)], { type: 'application/json' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'AI账号档案.json';
    document.body.appendChild(a); a.click(); a.remove();
    toast('已导出（不含密码字段）');
  });
  $('importBtn').addEventListener('click', function () { $('importFile').click(); });
  $('importFile').addEventListener('change', function (e) {
    var file = e.target.files[0];
    if (!file) return;
    file.text().then(function (text) {
      try {
        var imported = Core.parseImport(text);
        if (!imported.length) throw new Error('文件里没有有效账号档案');
        accounts = imported;
        save(); render(); toast('导入成功，共 ' + imported.length + ' 个档案');
      } catch (err) {
        window.alert('导入失败：' + err.message);
      }
      e.target.value = '';
    });
  });

  Core.PLATFORMS.forEach(function (p) {
    $('platformFilter').insertAdjacentHTML('beforeend', '<option value="' + p.id + '">' + esc(p.name) + '</option>');
    $('fPlatform').insertAdjacentHTML('beforeend', '<option value="' + p.id + '">' + esc(p.name) + '</option>');
  });

  load();
  render();
  setInterval(render, 60000); // 每分钟刷新冷却倒计时，到期自动变可用
})();
