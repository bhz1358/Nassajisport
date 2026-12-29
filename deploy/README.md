# راه‌اندازی روی سرور اوبونتو

اسکریپت `install.sh` همه‌چیز را خودکار انجام می‌دهد: Node.js، ساخت سایت، سرویس دائمی، nginx، HTTPS (اختیاری) و پشتیبان‌گیری روزانه.
روی Ubuntu 22.04 و 24.04 کار می‌کند.

## ۱. کد را روی سرور بیاورید

با SSH وارد سرور شوید و یکی از این دو راه:

**از گیت‌هاب (اگر سرور به github.com دسترسی دارد):**

```bash
apt-get install -y git
git clone https://github.com/bhz1358/Nassajisport.git nassaji
cd nassaji
```

اگر مخزن خصوصی است، گیت نام کاربری و یک Personal Access Token می‌خواهد (نه رمز گیت‌هاب).

**یا با فایل زیپ:** در صفحه‌ی مخزن در گیت‌هاب، دکمه‌ی Code ← Download ZIP را بزنید، بعد از کامپیوتر خودتان:

```bash
scp Nassajisport-main.zip user@172.27.110.7:~
ssh user@172.27.110.7
sudo apt-get install -y unzip && unzip Nassajisport-main.zip && cd Nassajisport-main/
```

## ۲. نصب

```bash
sudo bash deploy/install.sh
```

در پایان، آدرس سایت و **نام کاربری و رمز پنل مدیریت** نمایش داده می‌شود. بعد از اولین ورود، رمز را از بخش «مدیران» عوض کنید.

### اگر دانلودها کند است یا خطا می‌دهد

```bash
# آینه‌ی npm (مثلاً آینه‌ی داخلی دیتاسنتر یا https://registry.npmmirror.com)
sudo NPM_REGISTRY=https://registry.npmmirror.com bash deploy/install.sh

# اگر سرور از پروکسی استفاده می‌کند
sudo HTTPS_PROXY=http://proxy:port bash deploy/install.sh
```

### با دامنه و HTTPS

وقتی دامنه به IP عمومی این سرور اشاره کرد و پورت ۸۰ از اینترنت باز بود:

```bash
sudo DOMAIN=nassajisport.com EMAIL=you@example.com bash deploy/install.sh
```

بدون HTTPS هم سایت و پنل کار می‌کنند، ولی رمز پنل رمزنگاری‌نشده جابه‌جا می‌شود. برای سایت عمومی حتماً HTTPS بگیرید.

## به‌روزرسانی

نسخه‌ی جدید کد را مثل مرحله‌ی ۱ بگیرید (یا در همان پوشه `git pull`)، بعد:

```bash
sudo bash deploy/update.sh
```

یا یک بار `sudo bash deploy/update-command.sh` را بزنید و از آن به بعد فقط `sudo nassaji-update`.

قبل از هر به‌روزرسانی از داده‌ها پشتیبان گرفته می‌شود. داده‌ها، رمزها و تنظیمات دست نمی‌خورند.

## کجا چیست

| | مسیر |
|---|---|
| کد سایت | `/opt/nassaji/app` |
| داده‌ها (خبرها، جدول، بازیکنان، تنظیمات، عکس‌ها) | `/var/lib/nassaji/data` |
| پشتیبان روزانه (۱۴ روز آخر) | `/var/backups/nassaji` |
| تنظیمات سرور (رمز اولیه، کلید نشست) | `/etc/nassaji.env` |

### کافه نساجی (اتاق صوتی هواداران)

```bash
sudo bash deploy/voice.sh            # نصب سرور صدا (LiveKit) و وصل کردنش به سایت
sudo bash deploy/voice.sh remove     # خاموش و حذف کردن
```

تا این دستور اجرا نشود، «کافه نساجی» در سایت دیده نمی‌شود. صدا از nginx رد نمی‌شود: پورت‌های **UDP 7882** و **TCP 7881** باید
از اینترنت به این سرور برسد. اگر سرور پشت روتر دیتاسنتر است، از آن‌ها بخواهید این دو پورت را (با همان شماره) به سرور بفرستند.
بعد از پنل، بخش «کافه نساجی (اتاق صوتی)»، مشخص کنید چه کسانی اتاق بسازند. دعوت هواداران (بله، تلگرام، پیامک): پنل ← کافه نساجی ← «دعوت هواداران». تنظیمات: `/etc/livekit.yaml`؛ گزارش کار: `journalctl -u livekit`.

### ورود هواداران با پیامک (ملی پیامک)

```bash
sudo bash deploy/sms-key.sh          # کلید کنسول، یا کلید پنل پیامک همراه نام کاربری و شمارهٔ پترن (یا خط اختصاصی)
sudo bash deploy/sms-key.sh remove   # خاموش کردن
```

وضعیت، سقف روزانه و پیامک آزمایشی: پنل ← «مسابقهٔ پیش‌بینی».

### ترجمهٔ خودکار خبرها (انگلیسی و عربی)

**رایگان، روی همین سرور** (مدل متن‌باز Gemma 4؛ بدون کلید و هزینه):

```bash
sudo bash deploy/translator.sh          # نصب؛ اگر دانلود قطع شد همین را دوباره بزنید تا ادامه دهد
sudo bash deploy/translator.sh remove   # حذف
```

حداقل ۴٫۵ گیگ حافظهٔ آزاد و حدود ۵٫۵ گیگ دیسک می‌خواهد؛ با ۸٫۵ گیگ حافظهٔ آزاد و ۴ هسته مدل بزرگ‌تر و دقیق‌تر نصب می‌شود (حدود ۷ گیگ دیسک).
اگر سرور جا نداشته باشد چیزی عوض نمی‌شود. مترجم با کمترین اولویت کار می‌کند تا سایت کند نشود. گزارش: `journalctl -u nassaji-translator -n 50`.

**یا با سرویس بیرونی:**

نشانی و کلید سرویس ترجمه (هر سرویسی با قالب chat API شبیه OpenAI) فقط در `/etc/nassaji.env` نوشته می‌شود:

```
TRANSLATE_API_URL=https://…/v1
TRANSLATE_API_KEY=…
TRANSLATE_MODEL=…
```

بعد `systemctl restart nassaji`. وضعیت و ویرایش ترجمه‌ها: پنل ← «ترجمه (انگلیسی و عربی)».

```bash
sudo systemctl status nassaji     # وضعیت
sudo systemctl restart nassaji    # راه‌اندازی دوباره
sudo journalctl -u nassaji -f     # لاگ‌ها
```

**عکس‌های وردپرس:** لازم نیست از cPanel چیزی کپی کنید. بعد از درون‌ریزی فایل XML در پنل، این دستور همه‌ی عکس‌ها را مستقیم از آدرس‌های عمومی سایت قدیم دانلود می‌کند:

```bash
sudo bash deploy/fetch-media.sh https://nassajisport.com
```

اجرای دوباره فقط عکس‌های جاافتاده را می‌گیرد. فهرست عکس‌هایی که دانلود نشدند در `/var/lib/nassaji/data/uploads/fetch-failed.txt` است.

**برگرداندن پشتیبان:**

```bash
sudo systemctl stop nassaji
sudo tar -xzf /var/backups/nassaji/data-YYYY-MM-DD.tar.gz -C /var/lib/nassaji
sudo chown -R nassaji:nassaji /var/lib/nassaji/data
sudo systemctl start nassaji
```

پشتیبان‌ها روی همین سرورند. یک نسخه را هر از گاهی جای دیگری هم نگه دارید.

## Security hardening

After `install.sh` (and again after re-running it), run once as root:

```
sudo bash deploy/harden.sh
```

It hides the nginx version and rate-limits requests (sign-in pages strictly), opens only SSH/HTTP/HTTPS
in the firewall (ufw), bans repeated SSH guessing and sign-in flooding (fail2ban), turns on
automatic security updates, runs the site with fewer rights (systemd), locks down the secrets file
and data folder, and turns off direct root login over SSH (password login stays on). Every step
checks itself and is undone if it would break the site or SSH.

Each update also puts the site inside a stricter fence (`deploy/sandbox.sh`: read-only system, writes
only to its data and cache; taken away by itself if the site doesn't answer, `off` turns it off). The
code belongs to root and is built by a user of its own (`nassaji-build`) that can't read the data.

```
sudo bash deploy/security-check.sh                 # checks everything, changes nothing
sudo bash deploy/update-command.sh [user]          # then updates are just: sudo nassaji-update
sudo bash deploy/admin-lock.sh password [name]     # a second password in front of the panel (off: undo)
sudo bash deploy/admin-lock.sh allow 1.2.3.4       # or only these addresses
```

Pages run only scripts with their own nonce (`lib/csp.ts`, `proxy.ts`). If that ever breaks something:
`CSP_LOOSE=1` in `/etc/nassaji.env` and `systemctl restart nassaji`.

The panel's sign-in page can be moved from `/admin/` to `/panel/<name>/` (panel → «تنظیمات» → «آدرس ورود
به پنل»); `/admin/` then answers «not found» to anyone who isn't signed in. If the address is lost,
`sudo bash deploy/admin-address.sh` shows it and `--reset` goes back to `/admin/login/`.

The admin login itself has a captcha (self-hosted image), locks an account for 15 minutes after
6 wrong passwords, logs every attempt (panel → «حساب من») and reports logins from new addresses
and account locks to the backup chat in Bale. Changing a password or «خروج از همهٔ دستگاه‌های
دیگر» ends all other sessions.
