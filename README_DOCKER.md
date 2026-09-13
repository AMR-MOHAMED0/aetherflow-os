# AetherFlow OS v5.0 — Docker Setup Guide (دليل تشغيل دوكر)

هذا الدليل يشرح كيفية تشغيل وتصدير المشروع باستخدام **Docker** ونقله لأي جهاز آخر بسهولة.

---

## 📁 الملفات التي تم إنشاؤها في المشروع
1. **`Dockerfile`**: ملف تعريف الـ Container بناءً على Python 3.11 مع تثبيت FFmpeg وكافة المكتبات المطلوبة.
2. **`docker-compose.yml`**: لتشغيل المشروع بأمر واحد وبشكل مستقر.
3. **`.dockerignore`**: لتجاهل الملفات غير الضرورية وتصغير حجم الـ Image.
4. **`server.py`**: تم تحديثه ليدعم التشغيل في بيئة Linux/Docker وعلى ربط الشبكة `0.0.0.0:5000`.

---

## 🚀 الطريقة الأولى: التشغيل المباشر من الكود على الجهاز الآخر

إذا كنت ستنقل مجلد المشروع إلى الجهاز الآخر (وكان الجهاز الآخر مثبتاً عليه Docker):

1. **انسخ مجلد المشروع** إلى الجهاز الجديد.
2. افتح الـ **Terminal** / **PowerShell** داخل مجلد المشروع.
3. شغل الأمر التالي لبناء وتشغيل الـ Container:
   ```bash
   docker compose up -d --build
   ```
4. افتح المتصفح على العنوان:
   - `http://localhost:5000`
   - أو عبر عنوان الـ IP الخاص بالجهاز في الشبكة: `http://<SERVER_IP>:5000`

---

## 📦 الطريقة الثانية: تصدير المشروع كملف جاهز (Docker Image `.tar`)

إذا كنت تريد إرسال ملف واحد جاهز للتجهيز بدون الحاجة لبناء الكود على الجهاز الآخر:

### على جهازك الحالي (بعد تثبيت Docker):
1. **بناء الـ Image**:
   ```bash
   docker build -t aetherflow-os .
   ```
2. **تصدير الـ Image إلى ملف `aetherflow-os.tar`**:
   ```bash
   docker save -o aetherflow-os.tar aetherflow-os
   ```
3. انقل الملف الناتج `aetherflow-os.tar` إلى الجهاز الآخر (عبر فلاشة أو شبكة).

### على الجهاز الآخر:
1. **استيراد الـ Image**:
   ```bash
   docker load -i aetherflow-os.tar
   ```
2. **تشغيل الـ Container**:
   ```bash
   docker run -d -p 5000:5000 --name aetherflow-os aetherflow-os
   ```
3. افتح المتصفح على: `http://localhost:5000`

---

## 🛠️ أوامر مفيدة للتحكم:
- **إيقاف الـ Container**: `docker compose down`
- **عرض السجلات (Logs)**: `docker compose logs -f`
- **إعادة تشغيل البروجيكت**: `docker compose restart`
