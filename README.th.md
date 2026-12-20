<p align="center"><img src="assets/icon.svg" width="64" alt="ไอคอน Bookmarks" /></p>

# FreeLens Bookmarks

**FreeLens 2.x · ทดสอบบน FreeLens 2.0.0**

[English](README.md)

เปิด Pods, Resource, รายการ Resource และเว็บลิงก์ที่ใช้งานเป็นประจำได้อย่างรวดเร็ว Pod Search Bookmark จดจำ Cluster, Namespace และชื่อ Service ทำให้ใช้ Bookmark เดิมได้แม้ชื่อ Pod เปลี่ยนหลัง Rollout

## ความสามารถ

- **Pod Search** บันทึกคำค้นหาจากชื่อ Service และเปิดหน้า Pods ของ FreeLens พร้อม Namespace ที่เลือก
- **Resource และ List Bookmark** เปิด Kubernetes Resource หรือรายการ Resource ใน Cluster ที่บันทึกไว้
- **URL Bookmark** เปิดลิงก์ HTTP(S) ผ่านเบราว์เซอร์เริ่มต้น
- **จัดการ Bookmark** แก้ไข ปักหมุด ค้นหา ลบ และจัดลำดับด้วยการลากหรือแป้นพิมพ์
- **จัดเก็บข้อมูลในเครื่อง** จดจำ Bookmark สถานะปักหมุด และลำดับหลังเปิดโปรแกรมใหม่

## เริ่มต้นใช้งาน

### สิ่งที่ต้องมี

- FreeLens 2.x โดยเวอร์ชันที่ทดสอบคือ 2.0.0
- Node.js 22 ขึ้นไปและ npm สำหรับ Build จาก Source Code
- Kubernetes Cluster ที่ตั้งค่าไว้ สำหรับ Bookmark ที่อ้างถึง Cluster

### ติดตั้งจาก GitHub Releases

1. เปิด **Releases** ใน GitHub repo ที่แจก Extension นี้ ไปที่ **Assets** คลิกขวาที่ `freelens-bookmarks.tgz` แล้วคัดลอกลิงก์ ตรวจว่าลิงก์ลงท้ายด้วย `.tgz`
2. เปิด **FreeLens → Extensions** (`Cmd+Shift+E` บน macOS หรือ `Ctrl+Shift+E` บน Windows และ Linux) วางลิงก์แล้วกด **Install**
3. หากอัปเกรดจากเวอร์ชันเดิม ให้กด **Replace** ตรวจว่า `freelens-bookmarks-local` มีสถานะ **Enabled** แล้วเปิด **Bookmarks**

ใช้ลิงก์ด้านล่างเพื่อติดตั้งเวอร์ชันล่าสุด เมื่อมีเวอร์ชันใหม่ ให้วางลิงก์เดิมในหน้า **Extensions** อีกครั้งเพื่ออัปเกรด

```text
https://github.com/mosmo1212312121/free-lens-bookmarks/releases/latest/download/freelens-bookmarks.tgz
```

FreeLens จะดาวน์โหลดไฟล์ `.tgz.sha256` ที่คู่กันมาตรวจอัตโนมัติ หากเป็น repo ส่วนตัวหรือต้องการติดตั้งแบบออฟไลน์ ให้ดาวน์โหลดทั้งสองไฟล์ไว้ในโฟลเดอร์เดียวกัน แล้ววางพาธของไฟล์ `.tgz` แทน ติดตั้งได้โดยไม่ต้องลง Node.js

### Build และติดตั้งจาก Source Code

รันคำสั่งจาก Repository Root

```sh
npm ci --ignore-scripts --legacy-peer-deps
npm run build
archive=$(npm pack --ignore-scripts --silent)
shasum -a 256 "$archive" > "$archive.sha256"
shasum -a 256 -c "$archive.sha256"
```

1. เปิด **FreeLens → Extensions**
2. ระบุ Absolute Path ของไฟล์ `.tgz` ที่สร้างขึ้น โดยเก็บไฟล์ Checksum ไว้ในโฟลเดอร์เดียวกัน
3. กด **Install** และยืนยันการติดตั้งหรือ Replace
4. ตรวจสอบสถานะ Extension เป็น **Enabled**

Checksum ที่สร้างในเครื่องใช้ตรวจสอบความถูกต้องของไฟล์ ควรติดตั้งแพ็กเกจจากแหล่งที่เชื่อถือได้

> [!IMPORTANT]
> ก่อนอัปเกรดให้สำรอง Extension Store ไว้ Extension ใช้ ID และ Storage Schema เดิม ส่วนเวอร์ชันเก่าอาจทิ้ง Pod Search Bookmark เมื่อบันทึกข้อมูล

## วิธีใช้งาน

### สร้าง Pod Search Bookmark

1. เปิด **Workloads → Pods** คลิกขวาที่ Pod แล้วเลือก **Add Pod Search Bookmark**
2. ตรวจสอบและแก้ไขข้อมูลในฟอร์มได้ ระบบแนะนำชื่อ Service จาก Workload Owner, Pod Template Hash หรือชื่อ Pod
3. กด **Save** แล้วเปิดหน้า **Bookmarks** และเลือกรายการที่บันทึกไว้

![หน้า Pods หลังเปิด Pod Search Bookmark บนคลัสเตอร์จำลอง](assets/freelens-pod-search-results.png)

สามารถเพิ่มเองได้จากปุ่ม **Add Pod Search** บนหน้า Bookmarks ตัวอย่างเช่น กรอกชื่อ Service `profile-service` และ Namespace `migration` ระบบจะเลือก Namespace แล้วค้นหาคำว่า `profile-service-`

> [!NOTE]
> Native Search ใช้การค้นหาแบบ Substring ชื่ออย่าง `other-profile-service-abc` อาจตรงกับคำค้นหาด้วย ตรวจสอบชื่อ Service ที่ระบบแนะนำ, Cluster, Namespace และผลลัพธ์ก่อนทำงานกับ Pod โดยกรอกชื่อ Service โดยไม่เติม `-*` กรณีเปิด Linked Search และ Cluster ที่จำกัด Namespace ยังไม่ได้ทดสอบยืนยัน

### จัดการ Bookmark

เปิด **Bookmarks** จาก Top Bar หรือ Sidebar ของ Cluster หรือใช้คำสั่ง **Bookmarks: Open** ใน Command Palette

| การใช้งาน | วิธีทำ |
| --- | --- |
| เปิด | คลิกชื่อ Bookmark หรือไอคอน Open |
| เพิ่ม URL | กด **Add URL** หรือใช้คำสั่ง **Bookmarks: Add URL** |
| เพิ่มรายการ Resource | กด **Add List** แล้วเลือก Cluster และ List |
| เพิ่ม Resource | เลือก **Bookmark...** จากเมนูแถวของ Resource ที่รองรับ |
| แก้ไข / ลบ | กดไอคอน Edit หรือ Remove |
| ปักหมุด / กรอง | กดไอคอน Pin หรือเลือก **Pinned** เพื่อกรองรายการ |
| จัดลำดับ | ลากไอคอนด้านหน้ารายการ หรือโฟกัสไอคอนแล้วกด ↑ / ↓ ภายในกลุ่มเดียวกัน |

รายการที่ปักหมุดอยู่เหนือรายการทั่วไป ล้างคำค้นหาในหน้า Bookmarks ก่อนจัดลำดับ สามารถจัดลำดับภายในกลุ่มที่ปักหมุดได้ขณะเปิดตัวกรอง Pinned

Resource และ List Bookmark จะสลับไปยัง Cluster ที่บันทึกไว้และรอการเชื่อมต่อ หากต้อง Authentication ให้ดำเนินการใน FreeLens คำสั่งเปิดที่ค้างอยู่จะหมดอายุหลัง 60 วินาที

## Resource ที่รองรับและข้อจำกัด

**รายการ Resource** ที่รองรับ ได้แก่ Pods, Deployments, ConfigMaps, Secrets, Services, Nodes, Namespaces และ Custom Resource Definitions

Resource Bookmark รองรับ Kubernetes Resource แบบ Built-in ที่ลงทะเบียนไว้ 30 ประเภท รวมถึง Workload, Storage, Network และ RBAC คลิกขวาที่ Pod เพื่อบันทึกคำค้นหา หรือคลิกขวาที่ Resource อื่นที่รองรับเพื่อบันทึกหน้ารายละเอียด ส่วน Custom Resource ชนิดอื่นและ List Route อื่นยังอยู่นอกขอบเขตที่รองรับ

## โครงสร้าง Repository

| พาธ | หน้าที่ |
| --- | --- |
| `src/main.ts` | IPC และจัดเก็บข้อมูลใน Main Process |
| `src/renderer.tsx` | หน้า FreeLens, เมนู และการเปิด Resource |
| `src/` | Bookmark Model, Validation, Store และ React UI |
| `test/` | Regression Test และ Desktop Test |
| `assets/` | รูปประกอบและภาพหน้าจอ |
| `docs/` | ผลทดสอบของเวอร์ชันก่อนหน้า |
| `.github/workflows/` | Workflow สำหรับ Release อัตโนมัติ |

รันคำสั่งพัฒนาจาก Repository Root โดย Build จะสร้างไฟล์ใน `dist/`

## การพัฒนาและทดสอบ

รันคำสั่งจาก Repository Root

```sh
npm run build
npm test
npm audit
```

Build จะตรวจ TypeScript และสร้าง Bundle ของ Main และ Renderer ด้วย webpack โดย React, MobX และ FreeLens Extension API มาจาก Host

สำหรับพัฒนาในเครื่อง ให้ Build แล้วติดตั้งด้วย Absolute Path ของ Repository Root ใน FreeLens Profile ที่แยกไว้สำหรับทดสอบ

รัน Desktop UI Test บน macOS

```sh
FREELENS_EXECUTABLE=/Applications/Freelens.app/Contents/MacOS/Freelens \
  npm run test:desktop
```

รัน Pod Search Integration Test ด้วยคลัสเตอร์จำลองบน Localhost

```sh
FREELENS_EXECUTABLE=/Applications/Freelens.app/Contents/MacOS/Freelens \
  node --test test/demo.cjs
```

Build ก่อนรัน Integration Test ซึ่งจะเขียนภาพผลทดสอบไว้ในโฟลเดอร์ Profile ชั่วคราวที่แสดงใน Test Log ควรใช้ Profile แยกสำหรับพัฒนา โดย Desktop Test ทั้งสองจะสร้าง Profile ชั่วคราวของตัวเอง หากต้องการทดสอบไฟล์แพ็กเกจ ให้ตั้งค่า `FREELENS_EXTENSION_PACKAGE` เป็น Absolute Path ของไฟล์นั้นร่วมกับ `FREELENS_EXECUTABLE`

## เผยแพร่ GitHub Release

[Workflow ของ FreeLens](.github/workflows/freelens-release.yml) ใช้ Node.js 24 Push Repository ที่มี Source Code, Lockfile และ Workflow ครบก่อนสร้าง Version Tag เปิดใช้งาน Actions และอนุญาตให้ขั้นตอนเผยแพร่เขียนไฟล์ลง Release ได้

- **ตรวจก่อนเผยแพร่ (แนะนำ)** Push tag เช่น `v0.1.10` แล้วไปที่ **Actions → FreeLens Extension Release → Run workflow** ระบุชื่อ tag ที่ push ไว้ เมื่อผ่านการตรวจ ระบบจะสร้าง Release หรือเผยแพร่ Draft ที่ตรงกับ tag นั้น การบันทึก Draft อย่างเดียวจะไม่เริ่ม workflow ให้ใช้วิธีนี้หากเปิด Immutable releases
- **เผยแพร่จากหน้า GitHub Releases** กด **Publish release** หน้า Release ของ repo สาธารณะจะเปิดให้คนอื่นเห็นทันที ระบบจึงตรวจสอบและแนบไฟล์ใน Release เดิม ควรรอให้ workflow สำเร็จก่อนแชร์ลิงก์

ระบบใช้ tag กำหนดเวอร์ชันแพ็กเกจในเครื่องที่รัน workflow เช่น `v0.1.10` จะได้ `freelens-bookmarks-local-0.1.10.tgz` และ `freelens-bookmarks.tgz` ที่มีเนื้อหาเหมือนกัน พร้อมไฟล์ `.sha256` ของแต่ละชื่อ หากต้องการระบุเวอร์ชันตายตัวให้คัดลอกลิงก์ไฟล์ที่มีเลขเวอร์ชัน หาก Audit, Build หรือ Regression Test ไม่ผ่าน ระบบจะไม่อัปโหลดไฟล์ ส่วน Desktop Test ต้องรันแยกบนเครื่องที่มี FreeLens

## ข้อมูลและความปลอดภัย

Extension เก็บข้อมูล Bookmark ใน Local Extension Store ของ FreeLens และปรับการเปิดหน้าและตัวกรองคำค้นหา การเข้าถึง Kubernetes ยังคงอยู่ภายใต้ Authentication และสิทธิ์ที่ Cluster กำหนด

> [!WARNING]
> ชื่อ Bookmark และ URL เก็บเป็น Plain Text ควรหลีกเลี่ยงการบันทึก Credential, Token หรือ Signed URL ระบบจะไม่ให้บันทึก URL ใหม่หรือแก้เป็น URL ที่ตรวจพบพารามิเตอร์ข้อมูลลับ แต่ตรวจจับได้ไม่ครบทุกกรณี ลิงก์เดิมที่เข้าข่ายยังเปิดได้และจะแสดงเฉพาะต้นทาง หากต้องการเปลี่ยนชื่อโดยเก็บลิงก์เดิม ให้เว้นช่อง URL ว่างไว้

สำหรับ macOS สามารถสำรองข้อมูล Bookmark ที่ `~/Library/Application Support/Freelens/extension-store/freelens-bookmarks-local/bookmarks.json` โดย Extension ใช้ ID เดิมในแต่ละ Release
