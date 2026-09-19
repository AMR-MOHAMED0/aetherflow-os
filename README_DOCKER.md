# AetherFlow OS — Docker Setup Guide (دليل تشغيل دوكر)

**Author & Owner:** Amr Mohamed Mahmoud

هذا الدليل يشرح كيفية تشغيل وتصدير مشروع **AetherFlow OS** باستخدام **Docker** ونقله لأي جهاز آخر بسهولة.

---

## 📁 ملفات Docker في المشروع
1. **`Dockerfile`**: ملف تعريف الـ Container بناءً على Python 3.11 مع تثبيت FFmpeg وكافة المكتبات المطلوبة.
2. **`docker-compose.yml`**: لتشغيل المشروع بأمر واحد وبشكل مستقر.
3. **`.dockerignore`**: لتجاهل الملفات غير الضرورية وتصغير حجم الـ Image.
4. **`server.py`**: السيرفر الخلفي المربوط على البورت `5000`.

---

## 🚀 الطريقة الأولى: التشغيل المباشر عبر Docker Compose

إذا كنت ستنقل مجلد المشروع إلى جهاز آخر مثبّت عليه Docker:

1. افتح الـ **Terminal** / **PowerShell** داخل مجلد المشروع.
2. شغل الأمر التالي لبناء وتشغيل الـ Container:
   ```bash
   docker compose up -d --build
   ```
3. افتح المتصفح على العنوان:
   - `http://localhost:5000`

---

## 📦 الطريقة الثانية: تصدير المشروع كملف Docker Image `.tar`

### على الجهاز الحالي:
1. **بناء الـ Image**:
   ```bash
   docker build -t aetherflow-os .
   ```
2. **تصدير الـ Image إلى `aetherflow-os.tar`**:
   ```bash
   docker save -o aetherflow-os.tar aetherflow-os
   ```

### على الجهاز الهدف:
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

## 🛠️ أوامر مفيدة:
- **إيقاف الـ Container**: `docker compose down`
- **عرض السجلات (Logs)**: `docker compose logs -f`
- **إعادة تشغيل البروجيكت**: `docker compose restart`
