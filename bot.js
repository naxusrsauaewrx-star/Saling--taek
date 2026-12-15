// bot.js — บอทคำสั่ง ! พร้อมเมนูปุ่ม (ปุ่มรับยศ: ถ้าให้ไปอ่านกฏอีกรอบ บอทจะให้ยศอัตโนมัติหลังผ่านไป 5 วินาที)
require('dotenv').config();
const {
  Client, GatewayIntentBits, Events, EmbedBuilder,
  ActionRowBuilder, ButtonBuilder, ButtonStyle, MessageFlags, AttachmentBuilder,
  PermissionFlagsBits, ChannelType, ModalBuilder, TextInputBuilder, TextInputStyle
} = require('discord.js');
const path = require('path');
const fs = require('fs');

const env = k => (process.env[k] || '').trim();
const BOT_TOKEN = env('BOT_TOKEN');
const GUILD_ID = env('GUILD_ID');
const STAFF_ROLE_ID = env('STAFF_ROLE_ID');            // (ไม่บังคับ) ยศทีมงานที่จะเห็นห้อง Ticket
const CLAIM_ROLE_ID = env('CLAIM_ROLE_ID');            // ยศที่จะให้อัตโนมัติ (บอทต้องมีสิทธิ์ Manage Roles และยศบอทต้องอยู่สูงกว่ายศนี้)
const TICKET_CATEGORY_ID = env('TICKET_CATEGORY_ID');  // (ไม่บังคับ) หมวดหมู่ที่จะสร้างห้อง Ticket

// ================= ตั้งค่า (แก้ตรงนี้) =================
const SITE = 'https://saling-taek-37jo.onrender.com';
const RULES_CHANNEL = 'https://discord.com/channels/1581984185898242150/1582117561145761904';
const COLOR = 0xd8b76a;

// ภาพตกแต่งในเมนู: ใส่ "ลิงก์ตรงของรูป" (ลงท้าย .jpg .png .webp)
// หรือชื่อไฟล์ในโฟลเดอร์ img ของ repo เช่น '/img/claim.jpg'
// ใช้ 'local:ชื่อไฟล์.gif' เพื่อส่งไฟล์จากโฟลเดอร์ img ที่อยู่ข้าง bot.js
// หมายเหตุ: ลิงก์ pin.it เป็นลิงก์หน้า Pinterest ไม่ใช่ไฟล์รูป ใช้แสดงในเมนูไม่ได้
const IMAGES = {
  claim: 'local:claim.jpg',               // !รับยศ
  serverRole: 'local:server.gif',    // !กฏเซิฟเวอร์รับยศ
  server: 'local:server.gif',        // !กฏเซิฟเวอร์
  country: 'local:country.gif',      // !กฏประเทศ
  gang: 'local:gang.gif',            // !กฏแก๊งค์
  welcome: 'local:welcome.gif',           // ระบบคนเข้า
  leave: 'local:leave.gif',               // ระบบคนออก
  ticket: 'local:ticket.gif'              // เมนู Ticket
};

const LINKS = {
  country: 'https://agent-6b1fe7725b4563737db4--superb-cendol-0e0f77.netlify.app/',
  gang: 'https://agent-6b1ff7fb9d52983a8fb4--superb-cendol-0e0f77.netlify.app/saling-taek/'
};

// ---------- ระบบ !ส่งdm (ปิดเซิร์ฟ + ส่ง DM แจ้งย้าย) ----------
const DM_GUILD_ID = '1457015951395389557';          // เซิร์ฟที่จะใช้คำสั่ง !ส่งdm
const DM_MEMBER_ROLE_ID = '1457023094727245844';    // ยศสมาชิกที่จะถูกปิดไม่ให้เห็นห้อง
const DM_EXCLUDE_IDS = new Set(['1306554575829995593']); // ห้ามส่ง DM หาเด็ดขาด
const DM_TEXT =
  'ขออภัยในความไม่สะดวก Discord Lopez Server นี้ได้ปิดลงแล้ว ขออณุญาตแจ้งให้ทราบว่าทางเราได้ทำการย้าย Server ไปที่ Server Saling  taek ' +
  'หากท่านประสงค์ต้องการที่จะเข้าร่วม สามารถกดเข้าร่วมได้เลย\n' +
  'https://discord.gg/prZtZmYntS';
let dmBroadcastRunning = false;
// =======================================================

const imageUrl = v => (!v ? null : v.startsWith('http') ? v : v.startsWith('/') ? SITE + v : null);

const withImage = (embed, image) => {
  const url = imageUrl(image);
  if (url) embed.setImage(url);
  return embed;
};

// รองรับรูปจากไฟล์ในเครื่อง ('local:xxx.gif' -> แนบไฟล์จากโฟลเดอร์ img)
const imageInfo = v => {
  if (v && v.startsWith('local:')) {
    const name = v.slice(6);
    // หาในโฟลเดอร์ img ก่อน แล้วลองโฟลเดอร์หลัก ถ้าไม่เจอเลยก็ส่งโดยไม่มีรูป (ไม่ให้บอทพัง)
    const found = [path.join(__dirname, 'img', name), path.join(__dirname, name)].find(p => fs.existsSync(p));
    if (!found) { console.error(`!! ไม่พบไฟล์รูป ${name} (ต้องอยู่ใน img/ หรือโฟลเดอร์เดียวกับ bot.js)`); return {}; }
    return { url: `attachment://${name}`, file: new AttachmentBuilder(found, { name }) };
  }
  const url = imageUrl(v);
  return url ? { url } : {};
};

const linkMenu = ({ title, desc, image, label, url }) => () => {
  const { url: imgUrl, file } = imageInfo(image);
  const embed = new EmbedBuilder().setColor(COLOR).setTitle(title).setDescription(desc);
  if (imgUrl) embed.setImage(imgUrl);
  return {
    embeds: [embed],
    files: file ? [file] : [],
    components: [new ActionRowBuilder().addComponents(
      new ButtonBuilder().setStyle(ButtonStyle.Link).setLabel(label).setURL(url)
    )]
  };
};

const buttons = (...defs) => new ActionRowBuilder().addComponents(
  defs.map(([id, label, style]) => new ButtonBuilder().setCustomId(id).setLabel(label).setStyle(style))
);

const claimMenu = () => {
  const { url, file } = imageInfo(IMAGES.claim);
  const embed = new EmbedBuilder().setColor(COLOR).setTitle('🎖️ รับยศ Saling Taek').setDescription('กดปุ่มด้านล่างเพื่อรับยศ');
  if (url) embed.setImage(url);
  return {
    embeds: [embed],
    files: file ? [file] : [],
    components: [buttons(['claim:start', 'รับยศ', ButtonStyle.Primary])]
  };
};

// ชื่อคำสั่ง (หลังเครื่องหมาย !) -> เมนู
const MENUS = {
  'รับยศ': claimMenu,
  'กฏเซิฟเวอร์รับยศ': linkMenu({
    title: '📜 กฎเซิร์ฟเวอร์ Saling Taek', desc: 'อ่านกฏ Server ได้ที่นี่',
    image: IMAGES.serverRole, label: 'อ่านกฏ', url: `${SITE}/role`
  }),
  'กฏเซิฟเวอร์': linkMenu({
    title: '📜 กฎเซิร์ฟเวอร์ Saling Taek', desc: 'อ่านกฏ Server ได้ที่นี่',
    image: IMAGES.server, label: 'อ่านกฏ', url: `${SITE}/rules`
  }),
  'กฏประเทศ': linkMenu({
    title: '🏛️ กฏประเทศ', desc: 'กฏประเทศสั้นๆกูย่อมาให้แล้ว',
    image: IMAGES.country, label: 'กฏประเทศ', url: LINKS.country
  }),
  'กฏแก๊งค์': linkMenu({
    title: '🔫 กฎแก๊งค์ Saling Taek',
    desc: 'อ่านกฏแก๊งค์ด้วย ไม่อ่านก็เรื่องของมึง ทำผิดมาไม่มีใครช่วยมึงได้นะ รับผิดชอบกับสิ่งที่มึงทำด้วย',
    image: IMAGES.gang, label: 'กฏแก๊งค์', url: LINKS.gang
  })
};
// ชื่อสะกดใกล้เคียง
MENUS['กฏแก๊ง'] = MENUS['กฏแก๊งค์'];
MENUS['กฏแก๊งก์'] = MENUS['กฏแก๊งค์'];

// ให้ ฎ/ฏ และ เซิร์ฟ/เซิฟ ใช้แทนกันได้ และตัดช่องว่าง
const norm = s => s.normalize('NFC').replace(/ฎ/g, 'ฏ').replace(/เซิร์ฟเวอร์/g, 'เซิฟเวอร์').replace(/\s+/g, '');

// ---------- ขั้นตอนถาม "อ่านกฏรึยัง?" (ตอบแบบเห็นคนเดียว) ----------
const S = ButtonStyle;
const CLAIM_DELAY_MS = 60000;        // ให้ยศหลังจากผ่านไป 1 นาที
const pendingClaims = new Set();    // กันกดซ้ำจนให้ยศหลายรอบ

// ส่งข้อความให้ไปอ่านกฏ แล้วให้ยศอัตโนมัติหลัง 5 วินาที
async function sendToReadThenGiveRole(i, text) {
  const canGive = !!CLAIM_ROLE_ID;
  await i.update({
    content: `${text}\n${RULES_CHANNEL}`,
    components: []
  });
  if (!canGive) return void console.error('ยังไม่ได้ตั้ง CLAIM_ROLE_ID ใน Environment จึงไม่ให้ยศ');
  if (pendingClaims.has(i.user.id)) return;
  pendingClaims.add(i.user.id);

  setTimeout(async () => {
    try {
      const member = await i.guild.members.fetch(i.user.id);
      if (member.roles.cache.has(CLAIM_ROLE_ID)) {
        await i.editReply({ content: 'คุณมียศนี้อยู่แล้ว ✅', components: [] });
      } else {
        await member.roles.add(CLAIM_ROLE_ID, 'รับยศอัตโนมัติผ่านปุ่มรับยศ');
        await i.editReply({ content: `✅ ให้ยศ <@&${CLAIM_ROLE_ID}> เรียบร้อยแล้ว\n${RULES_CHANNEL}`, components: [] });
      }
    } catch (e) {
      console.error('ให้ยศไม่สำเร็จ:', e.message);
      await i.editReply({ content: 'ให้ยศไม่สำเร็จ แจ้งแอดมินให้ตรวจสิทธิ์ Manage Roles และลำดับยศของบอท', components: [] }).catch(() => {});
    } finally {
      pendingClaims.delete(i.user.id);
    }
  }, CLAIM_DELAY_MS);
}

async function handleClaim(i) {
  switch (i.customId) {
    case 'claim:start':
      return i.reply({
        content: 'อ่านกฏรึยัง?',
        components: [buttons(['claim:read', 'อ่านแล้ว', S.Success], ['claim:notread', 'ยังไม่ได้อ่าน', S.Danger])],
        flags: MessageFlags.Ephemeral
      });
    case 'claim:read':
      return i.update({
        content: 'แน่ใจนะ?',
        components: [buttons(['claim:sure', 'แน่ใจ', S.Success], ['claim:notread', 'ยังไม่ได้อ่าน', S.Danger])]
      });
    case 'claim:notread':
      return sendToReadThenGiveRole(i, 'งั้นไปอ่านก่อน เดี๋ยวให้ยศ');
    case 'claim:sure':
      return i.update({
        content: 'ให้พูดใหม่อ่านกฏรึยัง?',
        components: [buttons(['claim:notread2', 'เออยังไม่อ่าน', S.Danger], ['claim:really', 'อ่านแล้วจริงๆ', S.Success])]
      });
    case 'claim:notread2':
      return sendToReadThenGiveRole(i, 'งั้นก็ไปอ่านซะ เดี๋ยวให้ยศ');
    case 'claim:really':
      return sendToReadThenGiveRole(i, 'งั้นไปอ่านอีกรอบให้เข้าใจไป เสร็จแล้วเดี๋ยวให้ยศเอง');
  }
}

// ================= ระบบแจ้งเตือนคนเข้า/ออก =================
const LINE = '━━━━━━━━━━━━━━━━━━';
const DATA_DIR = path.join(__dirname, 'data');
const CFG_FILE = path.join(DATA_DIR, 'config.json');
const loadCfg = () => { try { return JSON.parse(fs.readFileSync(CFG_FILE, 'utf8')); } catch { return {}; } };
const saveCfg = c => {
  try { fs.mkdirSync(DATA_DIR, { recursive: true }); fs.writeFileSync(CFG_FILE, JSON.stringify(c, null, 2)); }
  catch (e) { console.error('บันทึกค่าไม่สำเร็จ:', e.message); }
};
// ห้องที่ตั้งด้วย !welcome / !leave (ถ้าไฟล์หาย ใช้ค่าจาก Environment แทน)
const ENV_KEY = { welcome: 'WELCOME_CHANNEL_ID', leave: 'LEAVE_CHANNEL_ID' };
const channelFor = kind => loadCfg()[kind] || env(ENV_KEY[kind]);

const welcomeMsg = (guild, userId) => {
  const { url, file } = imageInfo(IMAGES.welcome);
  const embed = new EmbedBuilder().setColor(COLOR).setDescription(
    `ยินดีต้อนรับสู่พื้นที่ของ **${guild.name}**\n\n` +
    `ก่อนเข้าร่วมเป็นส่วนหนึ่งของเรา กรุณาทำตามขั้นตอนต่อไปนี้\n${LINE}\n` +
    `**1. ┃ READ THE RULES**\nอ่านกฎและข้อบังคับของเซิร์ฟเวอร์ให้ครบถ้วน\n\n` +
    `**2. ┃ GET YOUR ROLE**\nกดรับยศสมาชิกเพื่อปลดล็อกการเข้าถึงเซิร์ฟเวอร์\n${LINE}`
  );
  if (url) embed.setImage(url);
  return {
    content: `สวัสดีคุณ <@${userId}>`,
    embeds: [embed],
    files: file ? [file] : [],
    components: [new ActionRowBuilder().addComponents(
      new ButtonBuilder().setStyle(ButtonStyle.Link).setLabel('อ่านกฎ').setURL(RULES_CHANNEL)
    )]
  };
};

const leaveMsg = username => {
  const { url, file } = imageInfo(IMAGES.leave);
  const embed = new EmbedBuilder().setColor(0x8a1c1c).setDescription(
    `สมาชิกได้หายไปจากพื้นที่แห่งนี้แล้ว\n\n` +
    `**USER** ┃ "${username}"\n**STATUS** ┃ "DISCONNECTED"\n\n${LINE}\n\n` +
    `อ่าวไปละหรอ? งั้นก็ ไปตายไหนก็ไป\n\n**SALING TAEK ┃ THE END OF PRESENCE**`
  );
  if (url) embed.setImage(url);
  return { embeds: [embed], files: file ? [file] : [] };
};

const sendTo = async (client, channelId, payload) => {
  const ch = channelId && await client.channels.fetch(channelId).catch(() => null);
  if (!ch || !ch.isTextBased()) return false;
  await ch.send(payload);
  return true;
};

// ================= ระบบ Ticket =================
const TOPICS = {
  problem: { label: 'แจ้งปัญหา', text: 'กรุณาพิมพ์ปัญหาของคุณมาให้ละเอียด พร้อมหลักฐาน (ถ้ามี)' },
  info: { label: 'สอบถามข้อมูล', text: 'กรุณาพิมพ์ข้อมูลที่อยากทราบและโปรดรอแอดมินมาให้ข้อมูล' },
  land: {
    label: 'เล่นแลนด์', form: 'play',
    text: 'กรุณาพิมพ์ข้อมูลตามนี้\n1. ชื่อแก๊งค์ของคุณ\n2. ช่วงเวลาที่ต้องการเล่น\n3. เซิฟเวอร์ที่ต้องการเล่น\n\nกดปุ่ม **กรอกข้อมูล** ด้านล่างได้เลย'
  },
  airdrop: {
    label: 'ชนแอร์ดร็อป', form: 'play',
    text: 'กรุณาพิมพ์ข้อมูลตามนี้\n1. ชื่อแก๊งค์ของคุณ\n2. ช่วงเวลาที่ต้องการเล่น\n3. เซิฟเวอร์ที่ต้องการเล่น\n\nกดปุ่ม **กรอกข้อมูล** ด้านล่างได้เลย'
  },
  gang: {
    label: 'ติดต่อเข้าแก๊งค์', form: 'gang',
    text: 'กรุณาพิมพ์ข้อมูลรายละเอียดของคุณ\n1. ชื่อ IC\n2. อายุ\n3. อาวุธที่มี และตีบวกอะไรบ้าง\n4. เคยอยู่แก๊งค์มาก่อนมั้ย ถ้าเคยอยู่ แก๊งค์เดิมของคุณคืออะไร และออกเพราะสาเหตุอะไร\n\nกดปุ่ม **กรอกข้อมูล** ด้านล่างได้เลย'
  }
};
// ช่องกรอกในฟอร์ม [id, ป้ายชื่อ(<=45 ตัว), ยาวหลายบรรทัดไหม]
const FORMS = {
  play: [['gang', 'ชื่อแก๊งค์ของคุณ', false], ['time', 'ช่วงเวลาที่ต้องการเล่น', false], ['server', 'เซิฟเวอร์ที่ต้องการเล่น', false]],
  gang: [
    ['ic', 'ชื่อ IC', false], ['age', 'อายุ', false],
    ['weapon', 'อาวุธที่มี และตีบวกอะไรบ้าง', true],
    ['history', 'เคยอยู่แก๊งค์ไหนมาก่อน? เพราะอะไรถึงออก', true]
  ]
};

const ticketMenu = () => {
  const { url, file } = imageInfo(IMAGES.ticket);
  const embed = new EmbedBuilder().setColor(COLOR).setTitle('🎫 TICKET ┃ ติดต่อทีมงาน').setDescription(
    `หากมีปัญหาหรือต้องการติดต่อทีมงาน\n\n• แจ้งปัญหา\n• สอบถามข้อมูล\n• ติดต่อเล่นแลนด์\n• ติดต่อชนแอร์ดร็อป\n• ติดต่อขอเข้าแก๊งค์\n\n${LINE}\nกดปุ่ม Ticket เพื่อติดต่อ กดเล่นเดี๋ยวกูโบก`
  );
  if (url) embed.setImage(url);
  return {
    embeds: [embed],
    files: file ? [file] : [],
    components: [new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId('tk:open').setLabel('Ticket').setEmoji('🎫').setStyle(ButtonStyle.Primary)
    )]
  };
};

const ownerOf = ch => (ch.topic || '').startsWith('ticket:') ? ch.topic.slice(7) : null;
const safeName = u => {
  const n = u.username.toLowerCase().replace(/[^a-z0-9ก-๙_-]/g, '').slice(0, 40);
  return `ticket-${n || u.id}`;
};

async function openTicket(i) {
  const { guild, user } = i;
  const existing = guild.channels.cache.find(c => ownerOf(c) === user.id);
  if (existing) return i.reply({ content: `คุณมี Ticket เปิดอยู่แล้ว 👉 ${existing}`, flags: MessageFlags.Ephemeral });

  await i.deferReply({ flags: MessageFlags.Ephemeral });
  const P = PermissionFlagsBits;
  const userPerms = [P.ViewChannel, P.SendMessages, P.ReadMessageHistory, P.AttachFiles, P.EmbedLinks];
  const overwrites = [
    { id: guild.roles.everyone.id, deny: [P.ViewChannel] },
    { id: user.id, allow: userPerms },
    { id: i.client.user.id, allow: [...userPerms, P.ManageChannels] }
  ];
  if (STAFF_ROLE_ID) overwrites.push({ id: STAFF_ROLE_ID, allow: userPerms });

  let ch;
  try {
    ch = await guild.channels.create({
      name: safeName(user), type: ChannelType.GuildText, topic: `ticket:${user.id}`,
      parent: TICKET_CATEGORY_ID || undefined, permissionOverwrites: overwrites
    });
  } catch (e) {
    console.error('สร้างห้อง Ticket ไม่สำเร็จ:', e.message);
    return i.editReply('สร้างห้อง Ticket ไม่สำเร็จ แจ้งแอดมินให้ตรวจสิทธิ์ Manage Channels ของบอท');
  }

  const row = new ActionRowBuilder().addComponents(
    Object.entries(TOPICS).map(([k, t]) => new ButtonBuilder().setCustomId(`tk:topic:${k}`).setLabel(t.label).setStyle(ButtonStyle.Secondary))
  );
  const closeRow = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId('tk:close').setLabel('ปิด Ticket').setEmoji('🔒').setStyle(ButtonStyle.Danger)
  );
  await ch.send({
    content: `<@${user.id}>`,
    embeds: [new EmbedBuilder().setColor(COLOR).setDescription(`สวัสดีคุณ <@${user.id}> ต้องการติดต่ออะไรหรอครับ?\nเลือกหัวข้อด้านล่างได้เลย`)],
    components: [row, closeRow]
  });
  return i.editReply(`เปิด Ticket ให้แล้ว 👉 ${ch}`);
}

async function handleTicket(i) {
  if (i.customId === 'tk:open') return openTicket(i);

  if (i.customId === 'tk:close') {
    const owner = ownerOf(i.channel);
    const ok = i.user.id === owner || i.memberPermissions?.has(PermissionFlagsBits.ManageChannels) ||
      (STAFF_ROLE_ID && i.member?.roles?.cache?.has(STAFF_ROLE_ID));
    if (!ok) return i.reply({ content: 'เฉพาะเจ้าของ Ticket หรือทีมงานเท่านั้นที่ปิดได้', flags: MessageFlags.Ephemeral });
    await i.reply('🔒 กำลังปิด Ticket ใน 5 วินาที...');
    return void setTimeout(() => i.channel.delete().catch(e => console.error('ลบห้อง Ticket ไม่สำเร็จ:', e.message)), 5000);
  }

  const [, kind, key] = i.customId.split(':');        // tk:topic:xxx  /  tk:form:xxx
  const topic = TOPICS[key];
  if (!topic) return;

  if (kind === 'topic') {
    const payload = { content: topic.text };
    if (topic.form) {
      payload.components = [new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId(`tk:form:${key}`).setLabel('กรอกข้อมูล').setEmoji('📝').setStyle(ButtonStyle.Success)
      )];
    }
    return i.reply(payload);
  }

  if (kind === 'form') {
    const modal = new ModalBuilder().setCustomId(`tkm:${key}`).setTitle(topic.label);
    modal.addComponents(FORMS[topic.form].map(([id, label, long]) =>
      new ActionRowBuilder().addComponents(
        new TextInputBuilder().setCustomId(id).setLabel(label).setRequired(true).setMaxLength(long ? 500 : 100)
          .setStyle(long ? TextInputStyle.Paragraph : TextInputStyle.Short)
      )
    ));
    return i.showModal(modal);
  }
}

async function handleTicketModal(i) {
  const key = i.customId.split(':')[1];
  const topic = TOPICS[key];
  if (!topic) return;
  const embed = new EmbedBuilder().setColor(COLOR).setTitle(`📝 ข้อมูล: ${topic.label}`).setFooter({ text: `ส่งโดย ${i.user.username}` });
  for (const [id, label] of FORMS[topic.form]) {
    embed.addFields({ name: label, value: i.fields.getTextInputValue(id).slice(0, 1000) || '-' });
  }
  return i.reply({
    content: `${STAFF_ROLE_ID ? `<@&${STAFF_ROLE_ID}> ` : ''}ทราบแล้วครับ กรุณารอแอดมินหรือหัวแก๊งค์มารับเรื่อง`,
    embeds: [embed]
  });
}

// ---------- เริ่มบอท ----------
if (!BOT_TOKEN) {
  console.error('ไม่พบ BOT_TOKEN ใน Environment บอทจึงไม่ทำงาน');
} else {
  const bot = new Client({
    intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMessages, GatewayIntentBits.MessageContent, GatewayIntentBits.GuildMembers]
  });

  bot.once(Events.ClientReady, () => console.log(`บอทออนไลน์แล้ว: ${bot.user.tag}`));
  bot.on(Events.Error, e => console.error('บอทมี error:', e.message));

  // คนเข้าเซิร์ฟ
  bot.on(Events.GuildMemberAdd, async member => {
    try {
      if (GUILD_ID && member.guild.id !== GUILD_ID) return;
      await sendTo(bot, channelFor('welcome'), welcomeMsg(member.guild, member.id));
    } catch (e) { console.error('ส่งข้อความต้อนรับไม่สำเร็จ:', e.message); }
  });

  // คนออกจากเซิร์ฟ
  bot.on(Events.GuildMemberRemove, async member => {
    try {
      if (GUILD_ID && member.guild.id !== GUILD_ID) return;
      await sendTo(bot, channelFor('leave'), leaveMsg(member.user?.username ?? 'unknown'));
    } catch (e) { console.error('ส่งข้อความคนออกไม่สำเร็จ:', e.message); }
  });

  bot.on(Events.MessageCreate, async msg => {
    try {
      if (msg.author.bot || !msg.guild || !msg.content.startsWith('!')) return;

      // !ส่งdm — ปิดยศสมาชิกไม่ให้เห็นห้อง แล้วส่ง DM หาทุกคนในเซิร์ฟ (ยกเว้นคนที่ห้าม)
      if (norm(msg.content.slice(1)).toLowerCase() === 'ส่งdm') {
        if (msg.guild.id !== DM_GUILD_ID) return;
        if (!msg.member?.permissions.has(PermissionFlagsBits.Administrator)) {
          return void msg.reply('คำสั่งนี้ใช้ได้เฉพาะแอดมิน (ต้องมีสิทธิ์ Administrator)');
        }
        if (dmBroadcastRunning) return void msg.reply('กำลังส่ง DM อยู่ รอให้เสร็จก่อนนะ');
        dmBroadcastRunning = true;
        try {
          const guild = msg.guild;

          // 1) ปิดการเห็นห้องของยศสมาชิก
          const role = guild.roles.cache.get(DM_MEMBER_ROLE_ID) || await guild.roles.fetch(DM_MEMBER_ROLE_ID);
          if (!role) return void msg.reply('ไม่พบยศสมาชิก ตรวจสอบ ID อีกครั้ง');
          await role.setPermissions(role.permissions.remove(PermissionFlagsBits.ViewChannel), 'ปิดเซิร์ฟ (!ส่งdm)');
          // ห้องที่ตั้งสิทธิ์ "อนุญาตให้เห็น" เฉพาะยศนี้ไว้ -> เปลี่ยนเป็นห้าม
          let chFixed = 0;
          for (const ch of guild.channels.cache.values()) {
            const ow = ch.permissionOverwrites?.cache.get(role.id);
            if (ow && ow.allow.has(PermissionFlagsBits.ViewChannel)) {
              await ch.permissionOverwrites.edit(role, { ViewChannel: false }).catch(e => console.error('แก้สิทธิ์ห้องไม่สำเร็จ:', ch.name, e.message));
              chFixed++;
            }
          }
          await msg.reply(`ปิดยศ ${role.name} ไม่ให้เห็นห้องแล้ว ✅ (แก้สิทธิ์รายห้อง ${chFixed} ห้อง)\nกำลังส่ง DM...`);

          // 2) ส่ง DM
          const members = await guild.members.fetch();
          let ok = 0, fail = 0, skipped = 0;
          const sleep = ms => new Promise(r => setTimeout(r, ms));
          for (const m of members.values()) {
            if (DM_EXCLUDE_IDS.has(m.id)) { skipped++; continue; } // ห้ามส่งเด็ดขาด
            let sent = false;
            for (let attempt = 0; attempt < 2 && !sent; attempt++) {
              try { await m.send(DM_TEXT); sent = true; }
              catch (e) {
                if (e.code === 50007 || m.user.bot) break; // ปิดรับ DM / เป็นบอท ลองซ้ำก็ไม่สำเร็จ
                await sleep(3000);                          // error อื่น (เช่น rate limit) รอแล้วลองอีกครั้ง
              }
            }
            sent ? ok++ : fail++;
            await sleep(1500); // กัน rate limit
          }
          await msg.channel.send(`ส่ง DM เสร็จแล้ว ✅\nสำเร็จ ${ok} • ส่งไม่ได้ ${fail} • ข้าม ${skipped}`);
        } catch (e) {
          console.error('!ส่งdm ผิดพลาด:', e.message);
          msg.reply('เกิดข้อผิดพลาด: ' + e.message).catch(() => {});
        } finally {
          dmBroadcastRunning = false;
        }
        return;
      }

      if (GUILD_ID && msg.guild.id !== GUILD_ID) return;

      // คำสั่งแอดมิน (ต้องมีสิทธิ์ Manage Server)
      const cmd = norm(msg.content.slice(1)).toLowerCase();
      if (['welcome', 'leave', 'testjoin', 'testleave', 'ticket'].includes(cmd)) {
        if (!msg.member?.permissions.has(PermissionFlagsBits.ManageGuild)) {
          return void msg.reply('คำสั่งนี้ใช้ได้เฉพาะแอดมิน (ต้องมีสิทธิ์ Manage Server)');
        }
        if (cmd === 'welcome' || cmd === 'leave') {
          const cfg = loadCfg(); cfg[cmd] = msg.channel.id; saveCfg(cfg);
          return void msg.reply(`ตั้งห้องนี้เป็นห้องแจ้งเตือน${cmd === 'welcome' ? 'คนเข้า' : 'คนออก'}แล้ว ✅\n` +
            `(ถ้าอยากให้จำถาวรหลัง Render รีสตาร์ต ให้เพิ่ม Environment \`${ENV_KEY[cmd]}\` = \`${msg.channel.id}\`)`);
        }
        if (cmd === 'testjoin' || cmd === 'testleave') {
          const kind = cmd === 'testjoin' ? 'welcome' : 'leave';
          const payload = kind === 'welcome' ? welcomeMsg(msg.guild, msg.author.id) : leaveMsg(msg.author.username);
          const sent = await sendTo(bot, channelFor(kind), payload);
          return void msg.reply(sent ? 'ส่งข้อความทดสอบแล้ว ✅' : `ยังไม่ได้ตั้งห้อง ให้พิมพ์ !${kind} ในห้องที่ต้องการก่อน`);
        }
        if (cmd === 'ticket') return void msg.channel.send(ticketMenu());
      }

      const menu = MENUS[norm(msg.content.slice(1))];
      if (menu) await msg.channel.send(menu());
    } catch (e) {
      console.error('ส่งเมนูไม่สำเร็จ:', e.message);
    }
  });

  bot.on(Events.InteractionCreate, async i => {
    try {
      if (i.isButton() && i.customId.startsWith('claim:')) await handleClaim(i);
      else if (i.isButton() && i.customId.startsWith('tk:')) await handleTicket(i);
      else if (i.isModalSubmit() && i.customId.startsWith('tkm:')) await handleTicketModal(i);
    } catch (e) {
      console.error('จัดการปุ่มไม่สำเร็จ:', e.message);
    }
  });

  bot.login(BOT_TOKEN).catch(e => {
    console.error('ล็อกอินบอทไม่สำเร็จ:', e.message);
    if (/disallowed intents/i.test(e.message)) {
      console.error('>> ไปที่ Developer Portal > Bot > Privileged Gateway Intents แล้วเปิด "Message Content Intent" และ "Server Members Intent" จากนั้น Save และรีสตาร์ต');
    }
  });
}
