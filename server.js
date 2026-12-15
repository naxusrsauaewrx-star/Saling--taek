require('dotenv').config();
const express = require('express');
const crypto = require('crypto');
const path = require('path');
const fs = require('fs');

const env = k => (process.env[k] || '').trim();
const CLIENT_ID = env('CLIENT_ID');
const CLIENT_SECRET = env('CLIENT_SECRET');
const BOT_TOKEN = env('BOT_TOKEN');
const GUILD_ID = env('GUILD_ID');
const ROLE_ID = env('ROLE_ID');
const BASE_URL = env('BASE_URL').replace(/\/+$/, '');   // ตัด / ท้ายออกให้อัตโนมัติ
const PORT = env('PORT') || 3000;
const REDIRECT = `${BASE_URL}/callback`;
const API = 'https://discord.com/api/v10';
const UA = { 'User-Agent': `DiscordBot (${BASE_URL || 'https://example.com'}, 1.0)` };   // Discord ต้องการ User-Agent แบบนี้
// อ่าน response แบบไม่พัง (ถ้าโดน Cloudflare/Discord บล็อกจะได้ข้อความ ไม่ใช่ JSON)
const readJson = async r => { const t = await r.text(); try { return JSON.parse(t); } catch { return { code: 0, message: t.slice(0, 200) }; } };
const isBlocked = o => /blocked from accessing|rate limit|1015|cloudflare/i.test(typeof o === 'string' ? o : JSON.stringify(o || ''));
const app = express();

const missing = ['CLIENT_ID', 'CLIENT_SECRET', 'BOT_TOKEN', 'GUILD_ID', 'ROLE_ID', 'BASE_URL'].filter(k => !env(k));
if (missing.length) console.error('!! ขาด Environment:', missing.join(', '));

// state แบบเซ็นลายเซ็น (ไม่พึ่ง cookie) -> ใช้ได้แม้ Discord เด้งไปแอปแล้วกลับมาเบราว์เซอร์อีกตัว
const sign = s => crypto.createHmac('sha256', CLIENT_SECRET || 'x').update(s).digest('hex');
const makeState = () => {
  const payload = `${Date.now().toString(36)}.${crypto.randomBytes(8).toString('hex')}`;
  return `${payload}.${sign(payload)}`;
};
const checkState = st => {
  const parts = String(st || '').split('.');
  if (parts.length !== 3) return false;
  const payload = `${parts[0]}.${parts[1]}`;
  const a = Buffer.from(sign(payload)), b = Buffer.from(parts[2]);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return false;
  return Date.now() - parseInt(parts[0], 36) < 10 * 60 * 1000;   // หมดอายุ 10 นาที
};

app.get('/health', (req, res) => res.send('ok v5 role+bot'));
app.use('/img', express.static(path.join(__dirname, 'img')));
app.get('/img/:name', (req, res, next) => {
  const name = path.basename(req.params.name);
  if (!/\.(jpe?g|png|webp|gif)$/i.test(name)) return next();
  res.sendFile(path.join(__dirname, name), err => err && next());
});

app.get('/', (req, res) => res.redirect('/role'));   // เปิดลิงก์หลักแล้วไปหน้ารับยศ
app.get('/rules', (req, res) => res.sendFile(path.join(__dirname, 'index.html')));  // หน้ากฎเดิม
app.get('/role', (req, res) => res.sendFile(path.join(__dirname, 'role.html')));

// หน้าตรวจระบบ: เปิด /diag เพื่อดูว่าตั้งค่าอะไรผิด (ไม่แสดงความลับ) -- ตรวจเสร็จแล้วลบ route นี้ได้
app.get('/diag', async (req, res) => {
  const out = { missingEnv: missing, redirect_uri_ที่ต้องใส่ใน_Discord: REDIRECT };
  if (missing.length) return res.json(out);
  try {
    const h = { Authorization: `Bot ${BOT_TOKEN}`, ...UA };
    const me = await fetch(`${API}/users/@me`, { headers: h }).then(readJson);
    if (!me.id) { out.bot = isBlocked(me) ? 'Discord บล็อก IP ของ Render ชั่วคราว (rate limit) ไม่ใช่โทเคนผิด รอสักพักแล้วเปิดใหม่' : 'BOT_TOKEN ใช้ไม่ได้ (ผิดหรือถูก reset)'; out.detail = me; return res.json(out); }
    out.bot = `${me.username} (ok)`;
    out.client_id_ตรงกับบอท = me.id === CLIENT_ID;
    const [member, roles] = await Promise.all([
      fetch(`${API}/guilds/${GUILD_ID}/members/${me.id}`, { headers: h }).then(readJson),
      fetch(`${API}/guilds/${GUILD_ID}/roles`, { headers: h }).then(readJson)
    ]);
    if (!member.roles) { out.guild = 'บอทไม่ได้อยู่ในเซิร์ฟ หรือ GUILD_ID ผิด'; out.detail = member; return res.json(out); }
    if (!Array.isArray(roles)) { out.roles = 'ดึงรายชื่อยศไม่ได้'; out.detail = roles; return res.json(out); }
    const target = roles.find(r => r.id === ROLE_ID);
    if (!target) { out.role = 'ไม่พบ ROLE_ID นี้ในเซิร์ฟ (ผิด id)'; return res.json(out); }
    const mine = roles.filter(r => member.roles.includes(r.id) || r.id === GUILD_ID);
    const top = Math.max(...mine.map(r => r.position));
    const perms = mine.reduce((a, r) => a | BigInt(r.permissions), 0n);
    out.บอทมีสิทธิ์_Manage_Roles = !!((perms & 8n) || (perms & (1n << 28n)));
    out.ยศบอทสูงสุด_position = top;
    out.ยศที่จะให้_position = target.position;
    out.ยศบอทสูงกว่ายศที่จะให้ = top > target.position;
    out.ยศที่จะให้เป็นยศของบอท_หรือ_integration = !!target.managed;
    out.สรุป = (out.บอทมีสิทธิ์_Manage_Roles && out.ยศบอทสูงกว่ายศที่จะให้ && !target.managed)
      ? 'ฝั่งบอทพร้อมแล้ว ถ้ายังไม่ได้ยศให้เช็ก Redirect URI และ Logs'
      : 'แก้ตามข้อที่เป็น false ด้านบน';
  } catch (e) { out.error = e.message; }
  res.json(out);
});

app.get('/claim', (req, res) => {
  if (missing.length) { console.error('/claim: ขาด Environment:', missing.join(', ')); return res.redirect('/role?status=config'); }
  const q = new URLSearchParams({ client_id: CLIENT_ID, redirect_uri: REDIRECT, response_type: 'code', scope: 'identify', state: makeState() });
  res.redirect(`https://discord.com/oauth2/authorize?${q}`);
});

app.get('/callback', async (req, res) => {
  const done = status => res.redirect(`/role?status=${status}`);
  const { code, state, error } = req.query;
  if (error) return done('cancel');                                  // กดยกเลิกที่หน้า Discord
  if (!code || !checkState(state)) {
    console.error('Callback ผิดปกติ:', { hasCode: !!code, stateOk: checkState(state) });
    return done('expired');
  }
  try {
    const token = await fetch(`${API}/oauth2/token`, {
      method: 'POST', headers: UA,
      body: new URLSearchParams({ client_id: CLIENT_ID, client_secret: CLIENT_SECRET, grant_type: 'authorization_code', code, redirect_uri: REDIRECT })
    }).then(readJson);
    if (!token.access_token && isBlocked(token)) { console.error('Discord บล็อก IP (rate limit):', JSON.stringify(token)); return done('ratelimit'); }
    if (!token.access_token) { console.error('แลก token ไม่สำเร็จ:', JSON.stringify(token), '| REDIRECT =', REDIRECT); return done('oauth'); }
    const user = await fetch(`${API}/users/@me`, { headers: { Authorization: `Bearer ${token.access_token}`, ...UA } }).then(readJson);
    if (!user.id) { console.error('ดึง user ไม่สำเร็จ:', JSON.stringify(user)); return done(isBlocked(user) ? 'ratelimit' : 'error'); }

    const r = await fetch(`${API}/guilds/${GUILD_ID}/members/${user.id}/roles/${ROLE_ID}`, {
      method: 'PUT', headers: { Authorization: `Bot ${BOT_TOKEN}`, 'X-Audit-Log-Reason': 'Accepted rules on website', ...UA }
    });
    if (r.status === 204) return done('ok');
    const body = await r.text();
    console.error('Add role failed', r.status, body);
    if (r.status === 429 || isBlocked(body)) return done('ratelimit');
    let code2 = 0; try { code2 = JSON.parse(body).code; } catch {}
    if (code2 === 10007) return done('notmember');
    if (code2 === 50013 || r.status === 403) return done('perm');
    if (code2 === 10011) return done('config');
    return done('error');
  } catch (e) {
    console.error(e);
    done('error');
  }
});

app.listen(PORT, () => console.log(`เปิดเว็บที่ ${BASE_URL}`));

for (const f of ['index.html', 'role.html', 'bot.js']) {
  if (!fs.existsSync(path.join(__dirname, f))) console.error(`!! ไม่พบไฟล์ ${f} ใน repo`);
}

try { require('./bot'); } catch (e) { console.error('โหลด bot.js ไม่สำเร็จ:', e.message); }
