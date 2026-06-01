// XueNet — Seed allineato al nuovo schema (ER diagram)
// Crea l'account admin di Andrei, lo collega a Tongji University,
// crea canali, label, post (incluso uno targeted via to_label) e
// documenti allegati.
//
// Uso (dalla cartella server/):
//   node src/seed.js
//
// Prerequisito: aver girato `npm run migrate` almeno una volta
// (lo schema 001_schema.sql droppa e ricrea le tabelle).

const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });

const bcrypt = require('bcryptjs');
const db = require('./config/db');

const ADMIN_EMAIL    = 'andreipanait04@gmail.com';
const ADMIN_PASSWORD = 'Andrei';
const ADMIN_NAME     = 'Andrei Panait';
const HOME_UNI       = 'Tongji University';

async function main() {
  console.log('▶ Avvio seed XueNet (schema diagram)...\n');

  // ---------- 1. Tongji University ----------
  await db.query(
    `INSERT INTO universities (name) VALUES ($1) ON CONFLICT (name) DO NOTHING`,
    [HOME_UNI]
  );
  const uni = await db.query(`SELECT id FROM universities WHERE name = $1`, [HOME_UNI]);
  const universityId = uni.rows[0].id;
  console.log(`✓ University: ${HOME_UNI} (id=${universityId})`);

  // ---------- 2. Admin user ----------
  const passwordHash = await bcrypt.hash(ADMIN_PASSWORD, 10);
  const userRes = await db.query(
    `INSERT INTO users (email, password_hash, name, university_id, onboarding_complete)
     VALUES ($1, $2, $3, $4, TRUE)
     ON CONFLICT (email) DO UPDATE
       SET password_hash       = EXCLUDED.password_hash,
           name                = EXCLUDED.name,
           university_id       = EXCLUDED.university_id,
           onboarding_complete = TRUE
     RETURNING id`,
    [ADMIN_EMAIL, passwordHash, ADMIN_NAME, universityId]
  );
  const adminId = userRes.rows[0].id;
  console.log(`✓ Admin user: ${ADMIN_NAME} (id=${adminId})`);

  // ---------- 3. Role admin via user_roles ----------
  const adminRoleRes = await db.query(`SELECT id FROM roles WHERE name = 'admin'`);
  if (adminRoleRes.rows.length === 0) {
    throw new Error(`Role 'admin' non trovato. Hai runnato 'npm run migrate'?`);
  }
  const adminRoleId = adminRoleRes.rows[0].id;
  await db.query(
    `INSERT INTO user_roles (user_id, role_id) VALUES ($1, $2)
     ON CONFLICT DO NOTHING`,
    [adminId, adminRoleId]
  );
  console.log(`✓ Admin role assegnato`);

  // ---------- 4. Channels ----------
  const channelDefs = [
    { name: 'International Office', desc: 'Comunicazioni ufficiali per studenti internazionali a Tongji' },
    { name: 'Housing',               desc: 'Dormitori, alloggi off-campus, manutenzione' },
    { name: 'Chinese Language',      desc: 'HSK, gruppi di studio, materiale didattico' },
    { name: 'Visa & Documents',      desc: 'Residence permit, visti, registrazione polizia' },
    { name: 'Events',                desc: 'Festival, party, sport, attività culturali' },
    { name: 'Food & Life',           desc: 'Ristoranti, supermercati, vita quotidiana a Shanghai' },
  ];

  const channelIds = {};
  for (const c of channelDefs) {
    const r = await db.query(
      `INSERT INTO channels (university_id, name, created_by, description)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (university_id, name) DO UPDATE
         SET description = EXCLUDED.description
       RETURNING id`,
      [universityId, c.name, adminId, c.desc]
    );
    channelIds[c.name] = r.rows[0].id;
  }
  console.log(`✓ ${channelDefs.length} channels`);

  // ---------- 5. Subscriptions (admin a tutti i canali) ----------
  for (const cid of Object.values(channelIds)) {
    await db.query(
      `INSERT INTO subscriptions (user_id, channel_id) VALUES ($1, $2)
       ON CONFLICT DO NOTHING`,
      [adminId, cid]
    );
  }
  console.log(`✓ Sottoscritto admin a tutti i canali`);

  // ---------- 6. Labels (sul canale International Office) ----------
  const intlOfficeId = channelIds['International Office'];
  const labelDefs = [
    { name: 'new students',       color: '#10b981' },
    { name: 'recurrent students', color: '#3b82f6' },
    { name: 'exchange',           color: '#f59e0b' },
  ];
  const labelIds = {};
  for (const l of labelDefs) {
    const r = await db.query(
      `INSERT INTO labels (channel_id, name, color)
       VALUES ($1, $2, $3)
       ON CONFLICT (channel_id, name) DO UPDATE SET color = EXCLUDED.color
       RETURNING id`,
      [intlOfficeId, l.name, l.color]
    );
    labelIds[l.name] = r.rows[0].id;
  }
  console.log(`✓ ${labelDefs.length} labels su #International Office`);

  // ---------- 7. Posts (incluso uno targeted a 'new students') ----------
  await db.query(`DELETE FROM posts WHERE author_id = $1 AND title LIKE '[DEMO]%'`, [adminId]);

  const posts = [
    {
      title: '[DEMO] Benvenuti su XueNet v1.0 — siamo LIVE! 🎉',
      content:
        'Cari studenti internazionali di Tongji, benvenuti nella prima piattaforma centralizzata pensata per voi.\n\n' +
        'Tutte le funzionalità sono attive: feed personalizzato, canali tematici, bookmark, sistema moderatori e announcement targeted via label.\n\n— Andrei (Admin)',
      channel: 'International Office',
      isAnnouncement: true,
      toLabel: null,
    },
    {
      title: '[DEMO] Pre-arrival checklist (Settembre 2026) — NEW STUDENTS',
      content:
        'Documenti da preparare PRIMA di partire:\n• Passaporto valido almeno 6 mesi\n• Visto X1/X2\n• JW202 originale\n• Certificato medico\n• Traduzioni asseverate dei titoli\n\nAll\'arrivo: registrazione polizia entro 24h, residence permit entro 30 giorni.',
      channel: 'International Office',
      isAnnouncement: true,
      toLabel: 'new students',
    },
    {
      title: '[DEMO] HSK 6 — gruppi studio in biblioteca ogni martedì',
      content:
        'Apriamo gruppi di studio HSK 6 in biblioteca centrale di Siping campus.\n\n📅 Ogni martedì 19:00–21:00\n📍 Sala lettura piano 2\n\nIscrizioni nei commenti, max 12 persone per gruppo.',
      channel: 'Chinese Language',
      isAnnouncement: false,
      toLabel: null,
    },
    {
      title: '[DEMO] Dorm Building 5 — interruzione acqua calda 28 maggio',
      content:
        'Manutenzione programmata della caldaia.\n\n⏰ Mercoledì 28 maggio, 09:00–14:00.\n\nVi consigliamo di organizzare doccia e bucato in anticipo. Per emergenze, portineria.',
      channel: 'Housing',
      isAnnouncement: true,
      toLabel: null,
    },
    {
      title: '[DEMO] Mid-Autumn Festival party 🥮',
      content:
        '📅 Sabato 14 settembre, dalle 18:00\n📍 Campo sportivo nord, Siping campus\n\n🥮 Mooncake gratuiti, lanterne, performance tradizionali, food stand internazionali. Portate amici!',
      channel: 'Events',
      isAnnouncement: false,
      toLabel: null,
    },
    {
      title: '[DEMO] Migliori ristoranti halal vicino a Tongji',
      content:
        'Lista aggiornata di ristoranti halal a piedi o linea 10:\n1. Xinjiang Restaurant — uscita 3 Tongji Daxue\n2. Beef Noodle House — via Siping 1239\n3. Lanzhou Lamian — via Zhangwu\n\nAggiungete i vostri nei commenti!',
      channel: 'Food & Life',
      isAnnouncement: false,
      toLabel: null,
    },
  ];

  const createdPostIds = [];
  for (const p of posts) {
    const r = await db.query(
      `INSERT INTO posts (title, content, author_id, channel_id, to_label, is_announcement)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id`,
      [
        p.title,
        p.content,
        adminId,
        channelIds[p.channel],
        p.toLabel ? labelIds[p.toLabel] : null,
        p.isAnnouncement,
      ]
    );
    createdPostIds.push(r.rows[0].id);
  }
  console.log(`✓ ${posts.length} posts (di cui ${posts.filter(p=>p.isAnnouncement).length} announcement)`);

  // ---------- 8. Un documento di esempio collegato a un post ----------
  // (Solo per mostrare il flow Document + PostAttachment; il file_url è
  // un placeholder finché non integri Cloudinary.)
  const docRes = await db.query(
    `INSERT INTO documents (title, content, file_url, file_type, category, author_id, channel_id)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     RETURNING id`,
    [
      'Checklist pre-partenza (PDF)',
      'PDF ufficiale con tutti i documenti da preparare.',
      'https://example.com/placeholder/checklist.pdf',
      'application/pdf',
      'Academic',
      adminId,
      channelIds['International Office'],
    ]
  );
  const docId = docRes.rows[0].id;
  await db.query(
    `INSERT INTO post_attachments (post_id, document_id) VALUES ($1, $2)
     ON CONFLICT DO NOTHING`,
    [createdPostIds[1], docId]   // attacchiamolo al post "Pre-arrival checklist"
  );
  console.log(`✓ 1 document allegato al post checklist`);

  // ---------- 9. Riepilogo ----------
  console.log('\n────────────────────────────────────────');
  console.log('  ✅ Seed completato.');
  console.log('────────────────────────────────────────');
  console.log(`  Login:    ${ADMIN_EMAIL}`);
  console.log(`  Password: ${ADMIN_PASSWORD}`);
  console.log(`  Ruolo:    admin (via user_roles)`);
  console.log(`  Univ.:    ${HOME_UNI}`);
  console.log('────────────────────────────────────────\n');

  process.exit(0);
}

main().catch((err) => {
  console.error('\n❌ Seed fallito:', err.message);
  console.error(err);
  process.exit(1);
});
