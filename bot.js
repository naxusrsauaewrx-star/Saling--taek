// bot.js — บอทคำสั่ง ! พร้อมเมนูปุ่ม (ปุ่มรับยศ: ถ้าให้ไปอ่านกฏอีกรอบ บอทจะให้ยศอัตโนมัติหลังผ่านไป 5 วินาที)
require('dotenv').config();
const {
  Client, GatewayIntentBits, Events, EmbedBuilder,
  ActionRowBuilder, ButtonBuilder, ButtonStyle, MessageFlags, AttachmentBuilder,
  PermissionFlagsBits, ChannelType, ModalBuilder, TextInputBuilder, TextInputStyle,
  StringSelectMenuBuilder, StringSelectMenuOptionBuilder, OverwriteType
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

// ================= ระบบสร้างยศ / ห้องเสียงส่วนตัว / ขอยศ =================
const SYS_IMG = { createRole: 'local:createrole.gif', voiceRoom: 'local:voiceroom.jpg', requestRole: 'local:requestrole.gif' };
const SYS_COLOR = { createRole: 0xc1121f, voiceRoom: 0xf2a7c3, requestRole: 0xe0707f };
const REQUEST_CHANNEL_ID = '1582574813703315536';   // ห้องที่ส่งคำขอยศไปให้เจ้าของยศ
const VOICE_ALWAYS_ROLE_ID = '1582335770579050536'; // ยศที่ได้สิทธิ์ทุกห้องเสียงที่สร้าง
const VOICE_CATEGORY_ID = env('VOICE_CATEGORY_ID'); // (ไม่บังคับ) ถ้าไม่ตั้ง จะสร้างในหมวดหมู่เดียวกับห้องที่โพสต์เมนู
const ROOM_IDLE_MS = 3 * 24 * 60 * 60 * 1000;       // ไม่มีใครเข้าห้อง 3 วัน -> ลบ
const MAX_ROLES_PER_USER = 5;                       // สร้างยศได้คนละกี่ยศ
const MAX_ROOMS_PER_USER = 1;                       // สร้างห้องได้คนละกี่ห้อง
const MAX_MENUS_PER_GUILD = 10;                     // เมนู !ขอยศ ที่อัปเดตอัตโนมัติ (เก่าสุดจะเลิกอัปเดต)

// ---------- เก็บข้อมูล (data/system.json) ----------
const SYS_FILE = path.join(DATA_DIR, 'system.json');
const SYS = (() => {
  try { const d = JSON.parse(fs.readFileSync(SYS_FILE, 'utf8')); return { roles: d.roles || {}, rooms: d.rooms || {}, menus: d.menus || [] }; }
  catch { return { roles: {}, rooms: {}, menus: [] }; }
})();
const saveSys = () => {
  try { fs.mkdirSync(DATA_DIR, { recursive: true }); fs.writeFileSync(SYS_FILE, JSON.stringify(SYS, null, 2)); }
  catch (e) { console.error('บันทึก system.json ไม่สำเร็จ:', e.message); }
};

// ---------- ตัวช่วย ----------
const eph = o => ({ ...o, flags: MessageFlags.Ephemeral });
const note = (text, color = 0xed4245) => new EmbedBuilder().setColor(color).setDescription(text);
const row = (...c) => new ActionRowBuilder().addComponents(...c);
const input = (id, label, placeholder, max, required, min = 1) =>
  row(new TextInputBuilder().setCustomId(id).setLabel(label).setPlaceholder(placeholder)
    .setStyle(TextInputStyle.Short).setMaxLength(max).setMinLength(required ? min : 0).setRequired(required));
const withPic = (embed, image) => {
  const { url, file } = imageInfo(image);
  if (url) embed.setImage(url);
  return file ? [file] : [];
};
const parseColor = s => {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec((s || '').trim());
  if (!m) return null;
  let h = m[1]; if (h.length === 3) h = [...h].map(c => c + c).join('');
  return parseInt(h, 16) || 0x000001; // 0 = สีเริ่มต้นของ Discord จึงใช้ 1 แทนดำ
};
const ownedRoles = (guild, userId) => Object.entries(SYS.roles)
  .filter(([id, r]) => r.guildId === guild.id && r.ownerId === userId && guild.roles.cache.has(id))
  .sort((a, b) => a[1].createdAt - b[1].createdAt);
const allRoles = guild => Object.entries(SYS.roles)
  .filter(([id, r]) => r.guildId === guild.id && guild.roles.cache.has(id))
  .sort((a, b) => a[1].createdAt - b[1].createdAt);
const ownedRooms = (guild, userId) => Object.entries(SYS.rooms)
  .filter(([id, r]) => r.guildId === guild.id && r.ownerId === userId && guild.channels.cache.has(id))
  .sort((a, b) => a[1].createdAt - b[1].createdAt);
const roleName = (guild, id) => guild.roles.cache.get(id)?.name ?? SYS.roles[id]?.name ?? 'ยศ';
const ownerName = (guild, id) => guild.members.cache.get(id)?.displayName ?? 'สมาชิก';

const roleSelect = (guild, customId, placeholder, entries, { multi = false, defaults = [], withOwner = false } = {}) =>
  row(new StringSelectMenuBuilder().setCustomId(customId).setPlaceholder(placeholder)
    .setMinValues(multi ? 0 : 1).setMaxValues(multi ? Math.max(1, entries.length) : 1)
    .addOptions(entries.map(([id, r]) => {
      const o = new StringSelectMenuOptionBuilder().setLabel(roleName(guild, id).slice(0, 100)).setValue(id).setDefault(defaults.includes(id));
      if (withOwner) o.setDescription(`เจ้าของ: ${ownerName(guild, r.ownerId)}`.slice(0, 100));
      return o;
    })));

// ---------- เมนู ----------
const createRoleMenu = () => {
  const embed = new EmbedBuilder().setColor(SYS_COLOR.createRole).setTitle('🎴 ┃ สร้างยศของคุณเอง').setDescription(
    `กดปุ่มด้านล่างเพื่อสร้างยศของคุณ\n${LINE}\n` +
    `**1. ┃ กดปุ่ม** สร้างยศของคุณ\n**2. ┃ ใส่ชื่อยศ** และโค้ดสี เช่น \`#FF66AA\`\n**3. ┃ กดสร้าง** รับยศทันที\n${LINE}\n` +
    `💡 ยศที่สร้างจะถูกบันทึก ใช้ได้กับ \`!สร้างห้องเสียง\` และ \`!ขอยศ\``);
  const files = withPic(embed, SYS_IMG.createRole);
  return { embeds: [embed], files, components: [buttons(['cr:open', '✨ สร้างยศของคุณ', ButtonStyle.Danger])] };
};

const voiceMenu = () => {
  const embed = new EmbedBuilder().setColor(SYS_COLOR.voiceRoom).setTitle('🌙 ┃ ห้องเสียงส่วนตัวของคุณ').setDescription(
    `กดปุ่มข้างล่างเพื่อสร้างห้องเสียงส่วนตัวของคุณ\n${LINE}\n` +
    `🔊 **สร้างห้อง** ┃ ตั้งชื่อห้อง + อิโมจิ แล้วเลือกยศที่เห็นห้อง\n🎭 **ยศที่เห็นห้อง** ┃ แก้ยศที่เห็นห้องของคุณภายหลัง\n${LINE}\n` +
    `⚠️ หากไม่มีใครเข้าห้องภายใน **3 วัน** ระบบจะลบห้องเพื่อป้องกันดิสรก\n` +
    `💡 แนะนำให้สร้างยศก่อนสร้างห้อง (\`!สร้างยศ\`)`);
  const files = withPic(embed, SYS_IMG.voiceRoom);
  return {
    embeds: [embed], files,
    components: [buttons(['vr:create', '🔊 สร้างห้อง', ButtonStyle.Success], ['vr:roles', '🎭 ยศที่เห็นห้อง', ButtonStyle.Secondary])]
  };
};

const requestMenu = guild => {
  const list = allRoles(guild);
  let lines = [], len = 0;
  for (const [n, [id, r]] of list.entries()) {
    const line = `\`${String(n + 1).padStart(2, '0')}\` <@&${id}> ┃ 👑 <@${r.ownerId}>`;
    if (len + line.length > 3300) { lines.push(`*…และอีก ${list.length - n} ยศ*`); break; }
    lines.push(line); len += line.length + 1;
  }
  const embed = new EmbedBuilder().setColor(SYS_COLOR.requestRole).setTitle('🎫 ┃ ขอยศเพื่อเห็นห้อง').setDescription(
    `กดปุ่มข้างล่างเพื่อเลือกยศเห็นห้อง\n${LINE}\n**ยศที่สามารถเห็นห้องได้คือ**\n\n` +
    (lines.length ? lines.join('\n') : '*ยังไม่มียศในระบบ สร้างได้ที่ `!สร้างยศ`*') +
    `\n${LINE}\n*รายชื่อยศอัปเดตอัตโนมัติเมื่อมีคนสร้างยศใหม่*`
  ).setFooter({ text: `ทั้งหมด ${list.length} ยศ` });
  const files = withPic(embed, SYS_IMG.requestRole);
  return { embeds: [embed], files, components: [buttons(['rq:open', '🎫 เลือกยศที่ต้องการ', ButtonStyle.Primary])] };
};

// อัปเดตเมนู !ขอยศ ทุกอันที่เคยโพสต์ไว้ (เรียกเมื่อมียศเพิ่ม/ลบ)
async function refreshRequestMenus(guild) {
  const p = requestMenu(guild);
  let changed = false;
  for (const m of SYS.menus.filter(x => x.guildId === guild.id)) {
    try {
      const ch = await guild.channels.fetch(m.channelId);
      const msg = await ch.messages.fetch(m.messageId);
      await msg.edit({ embeds: p.embeds, components: p.components });
    } catch (e) {
      if ([10003, 10008].includes(e.code)) { SYS.menus = SYS.menus.filter(x => x !== m); changed = true; }
      else console.error('อัปเดตเมนูขอยศไม่สำเร็จ:', e.message);
    }
  }
  if (changed) saveSys();
}
const registerRequestMenu = (msg) => {
  SYS.menus.push({ guildId: msg.guild.id, channelId: msg.channel.id, messageId: msg.id });
  const mine = SYS.menus.filter(x => x.guildId === msg.guild.id);
  if (mine.length > MAX_MENUS_PER_GUILD) SYS.menus = SYS.menus.filter(x => !mine.slice(0, mine.length - MAX_MENUS_PER_GUILD).includes(x));
  saveSys();
};

// ---------- !สร้างยศ ----------
async function crOpen(i) {
  if (ownedRoles(i.guild, i.user.id).length >= MAX_ROLES_PER_USER)
    return i.reply(eph({ embeds: [note(`คุณสร้างยศครบ ${MAX_ROLES_PER_USER} ยศแล้ว`)] }));
  return i.showModal(new ModalBuilder().setCustomId('crm:create').setTitle('✨ สร้างยศของคุณ').addComponents(
    input('name', 'ชื่อยศ', 'เช่น ก๊วนปาร์ตี้', 50, true),
    input('color', 'โค้ดสี (HEX)', '#FF66AA', 7, true, 3)
  ));
}

async function crCreate(i) {
  await i.deferReply({ flags: MessageFlags.Ephemeral });
  const guild = i.guild;
  const name = i.fields.getTextInputValue('name').replace(/\s+/g, ' ').trim();
  const color = parseColor(i.fields.getTextInputValue('color'));
  if (!name) return i.editReply({ embeds: [note('กรุณาใส่ชื่อยศ')] });
  if (color === null) return i.editReply({ embeds: [note('โค้ดสีไม่ถูกต้อง ใช้รูปแบบ HEX เช่น `#FF66AA`')] });
  if (ownedRoles(guild, i.user.id).length >= MAX_ROLES_PER_USER)
    return i.editReply({ embeds: [note(`คุณสร้างยศครบ ${MAX_ROLES_PER_USER} ยศแล้ว`)] });
  if (allRoles(guild).some(([id]) => roleName(guild, id).toLowerCase() === name.toLowerCase()))
    return i.editReply({ embeds: [note('มียศชื่อนี้อยู่ในระบบแล้ว ลองใช้ชื่ออื่นนะ')] });

  const role = await guild.roles.create({ name, color, permissions: [], mentionable: false, reason: `สร้างโดย ${i.user.tag} (!สร้างยศ)` });
  SYS.roles[role.id] = { guildId: guild.id, ownerId: i.user.id, name: role.name, createdAt: Date.now() };
  saveSys();
  await i.member.roles.add(role).catch(e => console.error('ให้ยศไม่สำเร็จ:', e.message));
  await i.editReply({ embeds: [new EmbedBuilder().setColor(color).setTitle('🎉 สร้างยศสำเร็จ')
    .setDescription(`ยศ <@&${role.id}> ถูกสร้างและมอบให้คุณแล้ว\n\nไปสร้างห้องเสียงได้ที่ \`!สร้างห้องเสียง\``)] });
  refreshRequestMenus(guild).catch(() => {});
}

// ---------- !สร้างห้องเสียง ----------
const drafts = new Map(); // userId -> { name, emoji, roleIds }
const pickEmoji = raw => {
  raw = (raw || '').trim();
  if (!raw) return '🔒';
  const first = typeof Intl.Segmenter === 'function'
    ? [...new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(raw)][0].segment : [...raw][0];
  return /\p{Extended_Pictographic}/u.test(first) ? first : '🔒';
};
const roomTitle = (emoji, name) => `${emoji} │・${name}`.slice(0, 100);

const draftPayload = (guild, userId) => {
  const d = drafts.get(userId);
  const mine = ownedRoles(guild, userId).slice(0, 25);
  const embed = new EmbedBuilder().setColor(SYS_COLOR.voiceRoom).setTitle('🔊 ตรวจสอบก่อนสร้างห้อง').setDescription(
    `**ชื่อห้อง** ┃ ${roomTitle(d.emoji, d.name)}\n` +
    `**ยศที่เห็นห้อง** ┃ ${d.roleIds.length ? d.roleIds.map(id => `<@&${id}>`).join(' ') : '*ยังไม่ได้เลือก*'}\n\n` +
    (mine.length ? 'เลือกยศที่ต้องการให้เห็นและเข้าห้องได้ แล้วกด **สร้างห้อง**'
      : '*คุณยังไม่มียศของตัวเอง (แนะนำให้สร้างยศก่อนด้วย `!สร้างยศ`) หรือกดสร้างห้องไปก่อนแล้วมาเลือกยศทีหลังที่ปุ่ม "ยศที่เห็นห้อง" ได้*'));
  const comps = [];
  if (mine.length) comps.push(roleSelect(guild, 'vr:pick', 'เลือกยศที่เห็นห้อง', mine, { multi: true, defaults: d.roleIds }));
  comps.push(buttons(['vr:confirm', '✅ สร้างห้อง', ButtonStyle.Success], ['vr:cancel', 'ยกเลิก', ButtonStyle.Secondary]));
  return { embeds: [embed], components: comps };
};

async function vrOpen(i) {
  const mine = ownedRooms(i.guild, i.user.id);
  if (mine.length >= MAX_ROOMS_PER_USER)
    return i.reply(eph({ embeds: [note(`คุณมีห้องเสียงอยู่แล้ว <#${mine[0][0]}>\nถ้าอยากสร้างใหม่ ต้องรอให้ห้องเดิมถูกลบก่อน`)] }));
  return i.showModal(new ModalBuilder().setCustomId('vrm:create').setTitle('🔊 สร้างห้องเสียง').addComponents(
    input('name', 'ชื่อห้อง', 'เช่น ห้องคุยเล่น', 40, true),
    input('emoji', 'อิโมจิหน้าห้อง (ไม่ใส่ = 🔒)', '🔒', 16, false)
  ));
}

async function vrModal(i) {
  const name = i.fields.getTextInputValue('name').replace(/\s+/g, ' ').trim();
  if (!name) return i.reply(eph({ embeds: [note('กรุณาใส่ชื่อห้อง')] }));
  drafts.set(i.user.id, { name, emoji: pickEmoji(i.fields.getTextInputValue('emoji')), roleIds: [] });
  return i.reply(eph(draftPayload(i.guild, i.user.id)));
}

async function vrPick(i) {
  const d = drafts.get(i.user.id);
  if (!d) return i.update({ embeds: [note('หมดเวลาแล้ว กรุณากดสร้างห้องใหม่อีกครั้ง')], components: [] });
  const owned = new Set(ownedRoles(i.guild, i.user.id).map(([id]) => id));
  d.roleIds = i.values.filter(id => owned.has(id));
  return i.update(draftPayload(i.guild, i.user.id));
}

async function vrCancel(i) {
  drafts.delete(i.user.id);
  return i.update({ embeds: [note('ยกเลิกการสร้างห้องแล้ว', 0x99aab5)], components: [] });
}

const VIEW_PERMS = [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.Connect, PermissionFlagsBits.Speak,
  PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory];

async function vrConfirm(i) {
  await i.deferUpdate();
  const guild = i.guild, userId = i.user.id;
  const d = drafts.get(userId);
  if (!d) return i.editReply({ embeds: [note('หมดเวลาแล้ว กรุณากดสร้างห้องใหม่อีกครั้ง')], components: [] });
  if (ownedRooms(guild, userId).length >= MAX_ROOMS_PER_USER)
    return i.editReply({ embeds: [note('คุณมีห้องเสียงอยู่แล้ว')], components: [] });

  const me = guild.members.me ?? await guild.members.fetchMe();
  const owned = new Set(ownedRoles(guild, userId).map(([id]) => id));
  const roleIds = d.roleIds.filter(id => owned.has(id));
  const overwrites = [
    { id: guild.id, type: OverwriteType.Role, deny: [PermissionFlagsBits.ViewChannel] },
    { id: me.id, type: OverwriteType.Member, allow: [...VIEW_PERMS, PermissionFlagsBits.ManageChannels] },
    { id: userId, type: OverwriteType.Member, allow: [...VIEW_PERMS, PermissionFlagsBits.MoveMembers, PermissionFlagsBits.MuteMembers] },
    ...roleIds.map(id => ({ id, type: OverwriteType.Role, allow: VIEW_PERMS }))
  ];
  if (guild.roles.cache.has(VOICE_ALWAYS_ROLE_ID)) overwrites.push({ id: VOICE_ALWAYS_ROLE_ID, type: OverwriteType.Role, allow: VIEW_PERMS });
  else console.error('!! ไม่พบยศ VOICE_ALWAYS_ROLE_ID ในเซิร์ฟ จึงไม่ได้ใส่ยศนี้ในห้อง');

  const parent = VOICE_CATEGORY_ID || i.channel?.parentId || undefined;
  const ch = await guild.channels.create({
    name: roomTitle(d.emoji, d.name), type: ChannelType.GuildVoice, parent,
    permissionOverwrites: overwrites, reason: `ห้องเสียงส่วนตัวของ ${i.user.tag}`
  });
  SYS.rooms[ch.id] = { guildId: guild.id, ownerId: userId, roleIds, name: d.name, createdAt: Date.now(), lastActive: Date.now() };
  saveSys();
  drafts.delete(userId);
  return i.editReply({ embeds: [new EmbedBuilder().setColor(0x57f287).setTitle('✅ สร้างห้องเสียงสำเร็จ').setDescription(
    `ห้องของคุณคือ <#${ch.id}>\n**ยศที่เห็นห้อง** ┃ ${roleIds.length ? roleIds.map(id => `<@&${id}>`).join(' ') : '*ยังไม่มี*'}\n\n` +
    `⚠️ หากไม่มีใครเข้าห้องภายใน 3 วัน ห้องจะถูกลบอัตโนมัติ`)], components: [] });
}

const roomRolesPayload = (guild, userId) => {
  const [roomId, room] = ownedRooms(guild, userId).at(-1);
  const mine = ownedRoles(guild, userId).slice(0, 25);
  const embed = new EmbedBuilder().setColor(SYS_COLOR.voiceRoom).setTitle('🎭 ยศที่เห็นห้อง').setDescription(
    `ห้อง <#${roomId}>\n**ยศที่เห็นห้องตอนนี้** ┃ ${room.roleIds.length ? room.roleIds.map(id => `<@&${id}>`).join(' ') : '*ไม่มี*'}\n\nเลือกยศใหม่จากเมนูด้านล่าง (บันทึกทันที)`);
  return { embeds: [embed], components: [roleSelect(guild, 'vr:edit', 'เลือกยศที่เห็นห้อง', mine, { multi: true, defaults: room.roleIds })] };
};

async function vrRolesOpen(i) {
  if (!ownedRooms(i.guild, i.user.id).length)
    return i.reply(eph({ embeds: [note('คุณยังไม่มีห้องเสียง กดปุ่ม "สร้างห้อง" ก่อนนะ')] }));
  if (!ownedRoles(i.guild, i.user.id).length)
    return i.reply(eph({ embeds: [note('คุณยังไม่มียศของตัวเอง สร้างได้ที่ `!สร้างยศ`')] }));
  return i.reply(eph(roomRolesPayload(i.guild, i.user.id)));
}

async function vrEdit(i) {
  await i.deferUpdate();
  const guild = i.guild;
  const rooms = ownedRooms(guild, i.user.id);
  if (!rooms.length) return i.editReply({ embeds: [note('ไม่พบห้องของคุณ')], components: [] });
  const [roomId, room] = rooms.at(-1);
  const ch = guild.channels.cache.get(roomId);
  const owned = new Set(ownedRoles(guild, i.user.id).map(([id]) => id));
  const next = i.values.filter(id => owned.has(id));
  for (const id of room.roleIds.filter(id => !next.includes(id))) await ch.permissionOverwrites.delete(id).catch(() => {});
  for (const id of next.filter(id => !room.roleIds.includes(id)))
    await ch.permissionOverwrites.edit(id, Object.fromEntries(['ViewChannel', 'Connect', 'Speak', 'SendMessages', 'ReadMessageHistory'].map(k => [k, true])));
  room.roleIds = next; saveSys();
  return i.editReply(roomRolesPayload(guild, i.user.id));
}

// ---------- !ขอยศ ----------
const PENDING = new Set(); // `${roleId}:${userId}`
async function rqOpen(i) {
  const have = i.member.roles.cache;
  const entries = allRoles(i.guild).filter(([id, r]) => r.ownerId !== i.user.id && !have.has(id)).slice(0, 100);
  if (!entries.length) return i.reply(eph({ embeds: [note('ตอนนี้ไม่มียศให้ขอ (คุณมีครบแล้ว หรือยังไม่มีใครสร้างยศ)', 0x99aab5)] }));
  const rows = [];
  for (let n = 0; n < entries.length; n += 25)
    rows.push(roleSelect(i.guild, `rq:pick:${n / 25}`, entries.length > 25 ? `เลือกยศ (กลุ่ม ${n / 25 + 1})` : 'เลือกยศที่ต้องการ', entries.slice(n, n + 25), { withOwner: true }));
  return i.reply(eph({ embeds: [note('เลือกยศที่ต้องการขอ เจ้าของยศจะได้รับคำขอของคุณ', SYS_COLOR.requestRole)], components: rows }));
}

async function rqPick(i) {
  await i.deferUpdate();
  const guild = i.guild, roleId = i.values[0], reg = SYS.roles[roleId];
  const fail = t => i.editReply({ embeds: [note(t)], components: [] });
  if (!reg || !guild.roles.cache.has(roleId)) return fail('ไม่พบยศนี้แล้ว');
  if (i.member.roles.cache.has(roleId)) return fail('คุณมียศนี้อยู่แล้ว');
  const key = `${roleId}:${i.user.id}`;
  if (PENDING.has(key)) return fail('คุณขอยศนี้ไปแล้ว กรุณารอเจ้าของยืนยัน');
  const ch = await guild.channels.fetch(REQUEST_CHANNEL_ID).catch(() => null);
  if (!ch?.isTextBased()) return fail('ส่งคำขอไม่ได้ (ไม่พบห้องรับคำขอ) กรุณาแจ้งแอดมิน');

  const embed = new EmbedBuilder().setColor(SYS_COLOR.requestRole).setTitle('🎫 คำขอยศใหม่')
    .setDescription(`<@${reg.ownerId}> สมาชิก <@${i.user.id}> ได้ขอยศ <@&${roleId}> เพื่อเห็นและเข้าห้องของคุณ\n\n**ต้องการให้เขาเห็นห้องหรือไม่?**`)
    .setThumbnail(i.member.displayAvatarURL());
  await ch.send({
    content: `🔔 <@${reg.ownerId}>`, embeds: [embed], allowedMentions: { users: [reg.ownerId] },
    components: [buttons([`rq:ok:${roleId}:${i.user.id}`, '✅ ต้องการ', ButtonStyle.Success], [`rq:no:${roleId}:${i.user.id}`, '❌ ไม่ต้องการ', ButtonStyle.Danger])]
  });
  PENDING.add(key);
  return i.editReply({ embeds: [note(`คุณได้ทำการขอยศ <@&${roleId}> แล้ว\nกรุณารอเจ้าของห้องยืนยัน`, 0x57f287)], components: [] });
}

async function rqDecide(i) {
  const [, action, roleId, userId] = i.customId.split(':');
  const guild = i.guild, reg = SYS.roles[roleId];
  if (!reg || !guild.roles.cache.has(roleId)) {
    PENDING.delete(`${roleId}:${userId}`);
    return i.update({ embeds: [note('ยศนี้ถูกลบไปแล้ว', 0x99aab5)], components: [], content: '' });
  }
  if (i.user.id !== reg.ownerId && !i.member.permissions.has(PermissionFlagsBits.Administrator))
    return i.reply(eph({ embeds: [note('ปุ่มนี้ใช้ได้เฉพาะเจ้าของยศเท่านั้น')] }));

  await i.deferUpdate();
  PENDING.delete(`${roleId}:${userId}`);
  const base = EmbedBuilder.from(i.message.embeds[0]);

  if (action === 'no') {
    base.setColor(0xed4245).setDescription(`${base.data.description.split('\n\n')[0]}\n\n❌ **ไม่อนุญาต** ┃ โดย <@${i.user.id}>`);
    return i.editReply({ content: '', embeds: [base], components: [] });
  }

  const member = await guild.members.fetch(userId).catch(() => null);
  if (!member) {
    base.setColor(0x99aab5).setDescription(`${base.data.description.split('\n\n')[0]}\n\n⚠️ ผู้ขอออกจากเซิร์ฟเวอร์ไปแล้ว`);
    return i.editReply({ content: '', embeds: [base], components: [] });
  }
  await member.roles.add(roleId, `เจ้าของยศอนุญาต (!ขอยศ)`);

  const rooms = Object.entries(SYS.rooms).filter(([id, r]) => r.guildId === guild.id && r.roleIds.includes(roleId) && guild.channels.cache.has(id));
  base.setColor(0x57f287).setDescription(
    `${base.data.description.split('\n\n')[0]}\n\n✅ **อนุญาตแล้ว** ┃ โดย <@${i.user.id}>` +
    (rooms.length ? '' : '\nℹ️ ยังไม่มีห้องเสียงที่ใช้ยศนี้'));
  await i.editReply({ content: '', embeds: [base], components: [] });

  for (const [id] of rooms) {
    const vc = guild.channels.cache.get(id);
    await vc.send({
      content: `<@${userId}> เจ้าของห้องอนุญาตให้คุณเห็นและเข้าร่วมห้องแล้ว คุณสามารถเข้าร่วมห้องนี้ได้แล้ว`,
      allowedMentions: { users: [userId] }
    }).catch(e => console.error('ส่งข้อความในห้องเสียงไม่สำเร็จ:', e.message));
  }
}

// ---------- ตัวจัดการ interaction ของระบบนี้ ----------
const SYS_HANDLERS = {
  'cr:open': crOpen, 'crm:create': crCreate,
  'vr:create': vrOpen, 'vrm:create': vrModal, 'vr:pick': vrPick, 'vr:confirm': vrConfirm,
  'vr:cancel': vrCancel, 'vr:roles': vrRolesOpen, 'vr:edit': vrEdit, 'rq:open': rqOpen
};
async function handleSystem(i) {
  const id = i.customId || '';
  const h = SYS_HANDLERS[id] || (id.startsWith('rq:pick:') ? rqPick : /^rq:(ok|no):/.test(id) ? rqDecide : null);
  if (!h) return false;
  if (!i.guild) return true;
  try { await h(i); }
  catch (e) {
    console.error(`ระบบ ${id} ผิดพลาด:`, e.message);
    const msg = /Missing Permissions|Missing Access/i.test(e.message)
      ? 'บอทไม่มีสิทธิ์พอ (ต้องมี Manage Roles / Manage Channels และยศบอทต้องอยู่สูงกว่า) กรุณาแจ้งแอดมิน'
      : 'เกิดข้อผิดพลาด ลองใหม่อีกครั้ง';
    const out = { embeds: [note(msg)], components: [] };
    if (i.deferred || i.replied) await i.editReply(out).catch(() => {});
    else await i.reply(eph(out)).catch(() => {});
  }
  return true;
}

// ล้างห้องเสียงที่ไม่มีคนเข้าเกิน 3 วัน
async function cleanupRooms(bot) {
  let changed = false;
  const now = Date.now();
  for (const [id, r] of Object.entries(SYS.rooms)) {
    try {
      const guild = bot.guilds.cache.get(r.guildId);
      if (!guild) continue;
      let ch;
      try { ch = await guild.channels.fetch(id); }
      catch (e) { if (e.code === 10003) { delete SYS.rooms[id]; changed = true; } continue; }
      if (ch.members?.size > 0) { r.lastActive = now; changed = true; continue; }
      if (now - r.lastActive >= ROOM_IDLE_MS) {
        await ch.delete('ห้องเสียงไม่มีคนเข้าเกิน 3 วัน');
        delete SYS.rooms[id]; changed = true;
        console.log(`ลบห้องเสียงที่ไม่มีคนใช้: ${r.name}`);
      }
    } catch (e) { console.error('ล้างห้องเสียงไม่สำเร็จ:', e.message); }
  }
  if (changed) saveSys();
}

// ---------- เริ่มบอท ----------
if (!BOT_TOKEN) {
  console.error('ไม่พบ BOT_TOKEN ใน Environment บอทจึงไม่ทำงาน');
} else {
  const bot = new Client({
    intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMessages, GatewayIntentBits.MessageContent, GatewayIntentBits.GuildMembers, GatewayIntentBits.GuildVoiceStates]
  });

  bot.once(Events.ClientReady, () => {
    console.log(`บอทออนไลน์แล้ว: ${bot.user.tag}`);
    setTimeout(() => cleanupRooms(bot), 20 * 1000);
    setInterval(() => cleanupRooms(bot), 60 * 60 * 1000);
  });

  // อัปเดตเวลาล่าสุดที่มีคนเข้าห้องเสียงส่วนตัว
  bot.on(Events.VoiceStateUpdate, (_old, now) => {
    const r = now.channelId && SYS.rooms[now.channelId];
    if (r && Date.now() - r.lastActive > 60 * 1000) { r.lastActive = Date.now(); saveSys(); }
  });
  bot.on(Events.ChannelDelete, ch => { if (SYS.rooms[ch.id]) { delete SYS.rooms[ch.id]; saveSys(); } });
  bot.on(Events.GuildRoleDelete, role => {
    if (!SYS.roles[role.id]) return;
    delete SYS.roles[role.id];
    for (const r of Object.values(SYS.rooms)) r.roleIds = r.roleIds.filter(id => id !== role.id);
    saveSys();
    refreshRequestMenus(role.guild).catch(() => {});
  });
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

      if (cmd === 'สร้างยศ') return void msg.channel.send(createRoleMenu());
      if (cmd === 'สร้างห้องเสียง') return void msg.channel.send(voiceMenu());
      if (cmd === 'ขอยศ') { const sent = await msg.channel.send(requestMenu(msg.guild)); registerRequestMenu(sent); return; }

      const menu = MENUS[norm(msg.content.slice(1))];
      if (menu) await msg.channel.send(menu());
    } catch (e) {
      console.error('ส่งเมนูไม่สำเร็จ:', e.message);
    }
  });

  bot.on(Events.InteractionCreate, async i => {
    try {
      if (await handleSystem(i)) return;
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
