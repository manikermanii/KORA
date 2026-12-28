# KORA AI — Desktop Agent (نسخه پایه)

این مخزن اسکلت اولیه اپلیکیشن دسکتاپ KORA AI است: رابط تیره، پوسته گفت‌وگو، صفحه تنظیمات Provider و قرارداد مشترک برای اتصال مدل‌ها.

## وضعیت فعلی

- [x] پوسته دسکتاپ Tauri 2 + React + TypeScript
- [x] رابط تیره فارسی و راست‌به‌چپ
- [x] صفحه چت اولیه (فعلاً نمایشی؛ هنوز به مدل وصل نیست)
- [x] کاتالوگ اولیه Gemini، Ollama و OpenAI-compatible
- [x] قرارداد مستقل AI Provider
- [ ] اتصال واقعی Gemini و Ollama
- [ ] افزودن/ویرایش پروفایل‌های دلخواه OpenAI-compatible
- [ ] ذخیره امن کلیدها در Windows Credential Manager / keyring
- [ ] SQLite برای مکالمات و تنظیمات
- [ ] Agent tools، حافظه و Scheduler
- [ ] Telegram connector

## پیش‌نیازهای ویندوز

1. Node.js نسخه LTS
2. Rust از طریق rustup
3. Microsoft C++ Build Tools (MSVC)
4. WebView2 Runtime (معمولاً در Windows 10/11 موجود است)

## اجرا در حالت توسعه

```powershell
npm install
npm run tauri dev
```

برای بررسی رابط در مرورگر (بدون قابلیت‌های Native):

```powershell
npm run dev
```

برای ساخت خروجی نصب:

```powershell
npm run tauri build
```

خروجی نصب‌کننده پس از build در مسیر `src-tauri/target/release/bundle/` قرار می‌گیرد.

## معماری Provider

هر اتصال مدل باید پشت قرارداد `AIProvider` در `src/core/providers/types.ts` قرار بگیرد. UI نباید مستقیماً به Gemini یا Ollama وابسته شود.

پروفایل OpenAI-compatible باید حداقل `name`، `baseUrl`، `model` و نوع احراز هویت داشته باشد. کلید API فقط از طریق لایه Native و Windows Credential Manager خوانده شود؛ آن را در localStorage، فایل تنظیمات عمومی یا متغیرهای `VITE_` ذخیره نکنید.

## امنیت اجرای ابزارها

در سیاست Mixed:
- کارهای کم‌خطر و از پیش مجاز می‌توانند خودکار اجرا شوند.
- دسترسی فایل، اجرای فرمان، حذف/تغییر داده و عملیات بیرونی باید با مجوز محدود و تأیید کاربر انجام شود.
- مدل به‌تنهایی نباید مجوز اجرای ابزار را تعیین کند.

## نکته مهم

این نسخه، پایه قابل توسعه پروژه است و هنوز یک Agent کامل نیست. ارسال پیام فعلاً محلی و نمایشی است؛ هیچ API یا فرمان سیستمی اجرا نمی‌شود.
