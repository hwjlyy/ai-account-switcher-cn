/* AI 账号切换助手核心：纯函数（状态流转、冷却倒计时、导入校验）。
   只管理账号档案备注，不存密码、不存 token、不碰任何软件的登录态。 */
(function (global) {
  'use strict';

  var PLATFORMS = [
    { id: 'antigravity', name: 'Antigravity 反重力', loginUrl: 'https://antigravity.google/', note: '在软件内退出当前 Google 账号后，用目标账号重新登录' },
    { id: 'cursor', name: 'Cursor', loginUrl: 'https://cursor.com/', note: '在 Cursor 设置里退出登录，再用目标账号登录' },
    { id: 'windsurf', name: 'Windsurf', loginUrl: 'https://windsurf.com/', note: '在 Windsurf 里退出账号后重新登录目标账号' },
    { id: 'trae', name: 'Trae', loginUrl: 'https://www.trae.ai/', note: '在 Trae 头像菜单退出，再登录目标账号' },
    { id: 'kiro', name: 'Kiro', loginUrl: 'https://kiro.dev/', note: '在 Kiro 里退出后用目标账号重新授权登录' },
    { id: 'chatgpt', name: 'ChatGPT', loginUrl: 'https://chatgpt.com/', note: '网页版退出后用目标账号登录' },
    { id: 'claude', name: 'Claude', loginUrl: 'https://claude.ai/', note: '网页版退出后用目标账号登录' },
    { id: 'gemini', name: 'Gemini', loginUrl: 'https://gemini.google.com/', note: '切换 Google 账号后打开 Gemini' }
  ];

  var STATUSES = ['available', 'cooling', 'disabled'];
  var STATUS_LABELS = { available: '可用', cooling: '冷却中', disabled: '停用' };

  /* 冷却到期自动视为可用（不改原始数据，展示层判定） */
  function effectiveStatus(account, now) {
    if (account.status === 'cooling' && account.resetAt && account.resetAt <= now) return 'available';
    return STATUSES.indexOf(account.status) >= 0 ? account.status : 'available';
  }

  function countdownText(resetAt, now) {
    if (!resetAt) return '';
    var diff = resetAt - now;
    if (diff <= 0) return '已恢复';
    var mins = Math.ceil(diff / 60000);
    if (mins < 60) return mins + ' 分钟后恢复';
    var hours = Math.floor(mins / 60), rest = mins % 60;
    if (hours < 24) return hours + ' 小时' + (rest ? rest + ' 分' : '') + '后恢复';
    var days = Math.floor(hours / 24);
    return days + ' 天' + (hours % 24) + ' 小时后恢复';
  }

  /* 标记某平台的当前使用账号：同平台其他账号取消当前标记（返回新数组） */
  function markCurrent(accounts, id) {
    var target = accounts.find(function (a) { return a.id === id; });
    if (!target) return accounts.slice();
    return accounts.map(function (a) {
      var copy = Object.assign({}, a);
      if (copy.platform === target.platform) copy.current = copy.id === id;
      return copy;
    });
  }

  function stats(accounts, now) {
    var s = { total: accounts.length, available: 0, cooling: 0, disabled: 0, byPlatform: {} };
    accounts.forEach(function (a) {
      var st = effectiveStatus(a, now);
      s[st] += 1;
      s.byPlatform[a.platform] = s.byPlatform[a.platform] || { total: 0, available: 0 };
      s.byPlatform[a.platform].total += 1;
      if (st === 'available') s.byPlatform[a.platform].available += 1;
    });
    return s;
  }

  function filterAccounts(accounts, opts, now) {
    opts = opts || {};
    var kw = (opts.keyword || '').trim().toLowerCase();
    return accounts.filter(function (a) {
      if (opts.platform && opts.platform !== '全部' && a.platform !== opts.platform) return false;
      if (opts.status && opts.status !== '全部' && effectiveStatus(a, now) !== opts.status) return false;
      if (kw) {
        var plat = PLATFORMS.find(function (p) { return p.id === a.platform; });
        var hay = ((plat ? plat.name : a.platform) + ' ' + a.label + ' ' + (a.plan || '') + ' ' + (a.note || '')).toLowerCase();
        if (hay.indexOf(kw) < 0) return false;
      }
      return true;
    });
  }

  /* 清洗账号对象：只保留档案字段，密码/token 等敏感字段一律丢弃 */
  function sanitizeAccount(raw, fallbackId) {
    if (!raw || typeof raw.label !== 'string' || !raw.label.trim()) return null;
    var platformIds = PLATFORMS.map(function (p) { return p.id; });
    return {
      id: typeof raw.id === 'string' && raw.id ? raw.id : fallbackId,
      platform: platformIds.indexOf(raw.platform) >= 0 ? raw.platform : 'antigravity',
      label: raw.label.trim().slice(0, 60),
      plan: typeof raw.plan === 'string' ? raw.plan.trim().slice(0, 40) : '',
      note: typeof raw.note === 'string' ? raw.note.trim().slice(0, 200) : '',
      status: STATUSES.indexOf(raw.status) >= 0 ? raw.status : 'available',
      resetAt: typeof raw.resetAt === 'number' && isFinite(raw.resetAt) ? raw.resetAt : null,
      current: !!raw.current
    };
  }

  function parseImport(text) {
    var data = JSON.parse(text);
    var list = Array.isArray(data) ? data : data.accounts;
    if (!Array.isArray(list)) throw new Error('文件格式不对：缺少 accounts 数组');
    return list.map(function (raw, i) { return sanitizeAccount(raw, 'import-' + i); })
      .filter(Boolean);
  }

  function serialize(accounts) {
    return JSON.stringify({
      app: 'ai-account-switcher-cn', version: 1,
      accounts: accounts.map(function (a) { return sanitizeAccount(a, a.id); }).filter(Boolean)
    }, null, 2);
  }

  var api = { PLATFORMS: PLATFORMS, STATUSES: STATUSES, STATUS_LABELS: STATUS_LABELS,
              effectiveStatus: effectiveStatus, countdownText: countdownText,
              markCurrent: markCurrent, stats: stats, filterAccounts: filterAccounts,
              sanitizeAccount: sanitizeAccount, parseImport: parseImport, serialize: serialize };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.AccountCore = api;
})(typeof window !== 'undefined' ? window : globalThis);
