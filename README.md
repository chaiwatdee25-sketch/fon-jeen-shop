# ขนมจีนพี่นิดเดียว — ระบบสั่งจองออนไลน์ & หลังร้าน

เว็บแอปสั่งจองขนมจีนน้ำยากะทิปลาทูขาไก่ พร้อมระบบคำนวณค่าส่ง โควตารายวัน คิวอาร์โค้ด PromptPay คิดยอดเงินตามบิลอัตโนมัติ ระบบบัญชีรายรับ-รายจ่าย และพิมพ์บิล (PDF / PNG / HTML)

---

## วิธีนำขึ้น GitHub Pages ให้ใช้งานได้จริง (3 ขั้นตอน)

### 1. อัปโหลดโค้ดขึ้น GitHub Repository
อัปโหลดไฟล์ทั้งหมดในโปรเจกต์นี้ขึ้น Repository บน GitHub ของคุณ (ที่ Branch `main` หรือ `master`)

### 2. เปิดใช้งาน GitHub Pages ด้วย GitHub Actions
1. ไปที่หน้า Repository บน GitHub → **Settings** → **Pages**
2. หัวข้อ **Build and deployment** → ช่อง **Source** เลือกเป็น **`GitHub Actions`**
3. โปรเจกต์มีไฟล์ `.github/workflows/deploy.yml` เตรียมไว้ให้แล้ว ระบบจะ Build (`npm run build`) และ Deploy อัตโนมัติทันที (ดูความคืบหน้าได้ที่แท็บ **Actions**)

### 3. เพิ่มโดเมนใน Firebase (สำคัญ — เพื่อให้ Google Login และหลังร้านทำงานได้)
1. เปิด [Firebase Console](https://console.firebase.google.com/) → เลือกโปรเจกต์ `gen-lang-client-0957509672`
2. ไปที่ **Authentication** → **Settings** → **Authorized domains**
3. กด **Add domain** แล้วใส่โดเมนเว็บของคุณ เช่น `<ชื่อผู้ใช้>.github.io` (หรือ Custom Domain ที่ใช้งาน)

---

## การรันทดสอบบนเครื่อง (Local Development)

```bash
npm install
npm run dev
```

Build สำหรับ Production:

```bash
npm run build
```
