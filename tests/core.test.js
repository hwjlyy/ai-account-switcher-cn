const assert = require('assert');
const C = require('../core.js');
let passed = 0;
function test(name, fn) { fn(); passed += 1; console.log('通过：' + name); }
const NOW = 1765700000000;

test('平台预设齐全且都是官方域名', () => {
  assert.strictEqual(C.PLATFORMS.length, 8);
  const ids = C.PLATFORMS.map(p => p.id);
  ['antigravity', 'cursor', 'windsurf', 'trae', 'kiro', 'chatgpt', 'claude', 'gemini']
    .forEach(id => assert.ok(ids.includes(id), id));
  C.PLATFORMS.forEach(p => assert.ok(/^https:\/\//.test(p.loginUrl), p.id));
});

test('冷却到期自动变可用，未到期保持冷却', () => {
  assert.strictEqual(C.effectiveStatus({ status: 'cooling', resetAt: NOW - 1000 }, NOW), 'available');
  assert.strictEqual(C.effectiveStatus({ status: 'cooling', resetAt: NOW + 3600000 }, NOW), 'cooling');
  assert.strictEqual(C.effectiveStatus({ status: 'disabled', resetAt: NOW - 1000 }, NOW), 'disabled');
  assert.strictEqual(C.effectiveStatus({ status: '未知状态' }, NOW), 'available');
});

test('倒计时文案', () => {
  assert.strictEqual(C.countdownText(NOW - 1, NOW), '已恢复');
  assert.strictEqual(C.countdownText(NOW + 30 * 60000, NOW), '30 分钟后恢复');
  assert.strictEqual(C.countdownText(NOW + 90 * 60000, NOW), '1 小时30 分后恢复');
  assert.strictEqual(C.countdownText(NOW + 26 * 3600000, NOW), '1 天2 小时后恢复');
  assert.strictEqual(C.countdownText(null, NOW), '');
});

test('标记当前账号只影响同平台', () => {
  const list = [
    { id: 'a', platform: 'cursor', label: '甲', current: true },
    { id: 'b', platform: 'cursor', label: '乙', current: false },
    { id: 'c', platform: 'kiro', label: '丙', current: true }
  ];
  const out = C.markCurrent(list, 'b');
  assert.strictEqual(out.find(x => x.id === 'a').current, false);
  assert.strictEqual(out.find(x => x.id === 'b').current, true);
  assert.strictEqual(out.find(x => x.id === 'c').current, true);
  assert.strictEqual(list[0].current, true); // 不改原数组
});

test('统计可用账号数（含冷却到期）', () => {
  const s = C.stats([
    { platform: 'cursor', status: 'available' },
    { platform: 'cursor', status: 'cooling', resetAt: NOW - 1 },
    { platform: 'cursor', status: 'cooling', resetAt: NOW + 999999 },
    { platform: 'kiro', status: 'disabled' }
  ], NOW);
  assert.deepStrictEqual([s.total, s.available, s.cooling, s.disabled], [4, 2, 1, 1]);
  assert.strictEqual(s.byPlatform.cursor.available, 2);
});

test('搜索与筛选', () => {
  const list = [
    { id: '1', platform: 'antigravity', label: '主力号', plan: 'Pro', status: 'available' },
    { id: '2', platform: 'cursor', label: '备用号', plan: 'Free', status: 'cooling', resetAt: NOW + 99999 }
  ];
  assert.strictEqual(C.filterAccounts(list, { keyword: '主力' }, NOW).length, 1);
  assert.strictEqual(C.filterAccounts(list, { keyword: '反重力' }, NOW).length, 1);
  assert.strictEqual(C.filterAccounts(list, { platform: 'cursor' }, NOW).length, 1);
  assert.strictEqual(C.filterAccounts(list, { status: 'available' }, NOW).length, 1);
  assert.strictEqual(C.filterAccounts(list, {}, NOW).length, 2);
});

test('导入清洗：密码/token 字段被丢弃', () => {
  const out = C.parseImport(JSON.stringify({ accounts: [
    { id: 'x', platform: 'cursor', label: '示例账号', password: 'secret123', token: 'abc', cookie: 'c' },
    { platform: '不存在的平台', label: '示例二' },
    { label: '' },
    null
  ] }));
  assert.strictEqual(out.length, 2);
  assert.ok(!('password' in out[0]) && !('token' in out[0]) && !('cookie' in out[0]));
  assert.strictEqual(out[1].platform, 'antigravity'); // 未知平台回退默认
  assert.throws(() => C.parseImport('{"foo":1}'));
  assert.throws(() => C.parseImport('坏文件'));
});

test('导出不含敏感字段且可往返', () => {
  const text = C.serialize([{ id: 'a', platform: 'kiro', label: '示例', password: 'x', status: 'available' }]);
  assert.ok(!text.includes('password'));
  const back = C.parseImport(text);
  assert.strictEqual(back[0].label, '示例');
});

console.log('\n全部 ' + passed + ' 项测试通过');
