import { login } from "./actions";
import { Captcha } from "./Captcha";
import { Field, Flash } from "./ui";
import { SubmitButton } from "./ui-client";
import { getUsers } from "@/lib/auth";
import { getSettings, logoUrl } from "@/lib/settings";

/** The panel's sign-in form, at /admin/login/ or at the address chosen in the panel (`door`). */
export function LoginForm({ searchParams, door }: { searchParams: Promise<Record<string, string>>; door?: string }) {
  const firstRun = getUsers().length === 0;
  return (
    <div className="a-login">
      <form action={login} className="a-card a-login-card">
        {door && <input type="hidden" name="door" value={door} />}
        <div className="a-login-brand">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={logoUrl(getSettings())} alt="" className="logo-img" width={56} height={56} />
          <div>
            <strong>{getSettings().title}</strong>
            <span>پنل مدیریت</span>
          </div>
        </div>
        <Flash searchParams={searchParams} />
        {firstRun && (
          <p className="a-hint">
            اولین ورود: نام کاربری و رمزی را وارد کنید که در تنظیمات سرور (ADMIN_USERNAME و ADMIN_PASSWORD) تعیین شده.
          </p>
        )}
        <Field label="نام کاربری">
          <input name="username" autoComplete="username" required dir="ltr" autoFocus />
        </Field>
        <Field label="رمز عبور">
          <input name="password" type="password" autoComplete="current-password" required dir="ltr" />
        </Field>
        <Captcha src={door ? `/panel/${door}/captcha/` : "/admin/login/captcha/"} />
        <SubmitButton>ورود</SubmitButton>
      </form>
    </div>
  );
}
