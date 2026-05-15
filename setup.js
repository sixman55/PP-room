require('dotenv').config();
const bcrypt   = require('bcryptjs');
const readline = require('readline');

const rl  = readline.createInterface({ input: process.stdin, output: process.stdout });
const ask = (q) => new Promise(resolve => rl.question(q, resolve));

async function main() {
  console.log('\n╔═══════════════════════════════════════════╗');
  console.log('║   ระบบห้องเช่า — Setup Wizard (MongoDB)   ║');
  console.log('╚═══════════════════════════════════════════╝\n');

  // เชื่อมต่อ MongoDB ก่อน
  const { mongoose, Admin, Room, Bank } = require('./middleware/db');
  await new Promise(resolve => setTimeout(resolve, 1500)); // รอ connect

  // ตั้ง Admin password
  const adminPw = await ask('🔑 ตั้งรหัสผ่าน Admin (Enter = ใช้ "admin1234"): ');
  const finalPw = adminPw.trim() || 'admin1234';
  const hash    = await bcrypt.hash(finalPw, 10);
  await Admin.findOneAndUpdate({ role: 'admin' }, { role: 'admin', pw_hash: hash }, { upsert: true });
  console.log(`   ✓ Admin password: "${finalPw}"\n`);

  // เพิ่มห้องตัวอย่าง (ถ้าอยากข้าม กด Enter)
  const addSample = await ask('➕ เพิ่มห้องตัวอย่าง (101-203) ไหม? (Y/n): ');
  if (addSample.trim().toLowerCase() !== 'n') {
    const samples = [
      { roomNo:'101', tenant:'คุณสมชาย ใจดี',  password:'1234', rent:4000, trash:50 },
      { roomNo:'202', tenant:'คุณมาลี รักดี',   password:'5678', rent:3500, trash:50 },
      { roomNo:'301', tenant:'คุณนิด สวยงาม',  password:'9999', rent:5000, trash:50 },
      { roomNo:'102', tenant:'คุณพีร์ เก่งมาก', password:'1111', rent:4000, trash:50 },
      { roomNo:'203', tenant:'คุณจ้อย สุขใจ',  password:'2222', rent:3500, trash:50 },
      { roomNo:'302', tenant:'',               password:'0000', rent:5000, trash:50 },
    ];
    for (const s of samples) {
      const pw_hash = await bcrypt.hash(s.password, 10);
      await Room.findOneAndUpdate(
        { roomNo: s.roomNo },
        { roomNo: s.roomNo, tenant: s.tenant, pw_hash, rent: s.rent, trash: s.trash, active: !!s.tenant },
        { upsert: true }
      );
      console.log(`   ✓ ห้อง ${s.roomNo} (${s.tenant || 'ว่าง'}) — รหัส: "${s.password}"`);
    }
  }

  // ตั้งข้อมูลธนาคาร default
  await Bank.findOneAndUpdate({}, { name:'ธนาคารกสิกรไทย', account:'123-4-56789-0', holder:'นายเจ้าของหอ ใจดี' }, { upsert: true });
  console.log('\n   ✓ ตั้งค่าธนาคารเริ่มต้นแล้ว');

  console.log('\n✅ Setup เสร็จสมบูรณ์! รัน: node server.js\n');
  rl.close();
  await mongoose.disconnect();
  process.exit(0);
}

main().catch(err => { console.error(err); rl.close(); process.exit(1); });
