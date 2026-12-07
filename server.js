const express = require("express");
const session = require("express-session");
const FileStore = require("session-file-store")(session);
const bcrypt = require("bcryptjs");
const fs = require("fs");
const path = require("path");
const helmet = require("helmet");

const app = express();
const PORT = process.env.PORT || 3000;
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, "data");
const DB_FILE = path.join(DATA_DIR, "planzy-data.json");
fs.mkdirSync(DATA_DIR, { recursive: true });
if (!fs.existsSync(DB_FILE)) fs.writeFileSync(DB_FILE, JSON.stringify({ users: [], homework: [] }, null, 2));
function readDB() {
  try { return JSON.parse(fs.readFileSync(DB_FILE, "utf8")); }
  catch { return { users: [], homework: [] }; }
}
function writeDB(data) {
  const tmp = DB_FILE + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2));
  fs.renameSync(tmp, DB_FILE);
}
app.use(helmet({ contentSecurityPolicy: false }));
app.use(express.json({ limit: "30kb" }));
app.set("trust proxy", 1);
app.use(session({
  store: new FileStore({ path: path.join(DATA_DIR, "sessions"), reapInterval: 3600 }),
  secret: process.env.SESSION_SECRET || "DEV_ONLY_change_this_secret_before_deploy_please",
  resave: false,
  saveUninitialized: false,
  cookie: { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", maxAge: 7 * 86400000 }
}));
app.use(express.static(path.join(__dirname, "public")));
const auth = (req, res, next) => req.session.userId ? next() : res.status(401).json({ error: "กรุณาเข้าสู่ระบบ" });

app.post("/api/register", async (req, res) => {
  const username = String(req.body.username || "").trim();
  const password = String(req.body.password || "");
  if (!/^[a-zA-Z0-9_]{3,24}$/.test(username)) return res.status(400).json({ error: "Username ต้องยาว 3–24 ตัว ใช้ a-z, 0-9 หรือ _" });
  if (password.length < 8 || password.length > 128) return res.status(400).json({ error: "รหัสผ่านต้องยาว 8–128 ตัว" });
  const data = readDB();
  if (data.users.some(u => u.username.toLowerCase() === username.toLowerCase())) return res.status(409).json({ error: "Username นี้มีผู้ใช้แล้ว" });
  const user = { id: Date.now().toString() + Math.random().toString(36).slice(2, 7), username, password_hash: await bcrypt.hash(password, 12), created_at: new Date().toISOString() };
  data.users.push(user); writeDB(data);
  req.session.regenerate(err => {
    if (err) return res.status(500).json({ error: "สร้าง session ไม่สำเร็จ" });
    req.session.userId = user.id; req.session.username = user.username; res.json({ username: user.username });
  });
});
app.post("/api/login", async (req, res) => {
  const username = String(req.body.username || "").trim(), password = String(req.body.password || "");
  const user = readDB().users.find(u => u.username.toLowerCase() === username.toLowerCase());
  if (!user || !(await bcrypt.compare(password, user.password_hash))) return res.status(401).json({ error: "Username หรือรหัสผ่านไม่ถูกต้อง" });
  req.session.regenerate(err => {
    if (err) return res.status(500).json({ error: "เข้าสู่ระบบไม่สำเร็จ" });
    req.session.userId = user.id; req.session.username = user.username; res.json({ username: user.username });
  });
});
app.post("/api/logout", (req, res) => req.session.destroy(() => res.json({ ok: true })));
app.get("/api/me", (req, res) => req.session.userId ? res.json({ username: req.session.username }) : res.status(401).json({ error: "ยังไม่ได้เข้าสู่ระบบ" }));
app.get("/api/homework", auth, (req, res) => res.json(readDB().homework.filter(t => t.user_id === req.session.userId).sort((a, b) => a.due.localeCompare(b.due))));
app.post("/api/homework", auth, (req, res) => {
  const { subject, name, due, teacher, status = "todo" } = req.body || {};
  if (!subject || !name || !due || !teacher || !["todo", "doing", "done"].includes(status)) return res.status(400).json({ error: "กรอกข้อมูลการบ้านให้ครบ" });
  const data = readDB();
  const item = { id: Date.now().toString() + Math.random().toString(36).slice(2, 5), user_id: req.session.userId, subject: String(subject).slice(0, 100), name: String(name).slice(0, 160), due: String(due).slice(0, 10), teacher: String(teacher).slice(0, 100), status, created_at: new Date().toISOString() };
  data.homework.push(item); writeDB(data); res.json({ id: item.id });
});
app.patch("/api/homework/:id", auth, (req, res) => {
  const status = req.body.status;
  if (!["todo", "doing", "done"].includes(status)) return res.status(400).json({ error: "สถานะไม่ถูกต้อง" });
  const data = readDB(), item = data.homework.find(t => t.id === req.params.id && t.user_id === req.session.userId);
  if (!item) return res.status(404).json({ error: "ไม่พบรายการ" });
  item.status = status; writeDB(data); res.json({ ok: true });
});
app.delete("/api/homework/:id", auth, (req, res) => {
  const data = readDB(), oldCount = data.homework.length;
  data.homework = data.homework.filter(t => !(t.id === req.params.id && t.user_id === req.session.userId));
  if (data.homework.length === oldCount) return res.status(404).json({ error: "ไม่พบรายการ" });
  writeDB(data); res.json({ ok: true });
});
app.listen(PORT, () => console.log(`Planzy server running at http://localhost:${PORT}`));
