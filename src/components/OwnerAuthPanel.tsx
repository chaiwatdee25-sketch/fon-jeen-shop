import { useState } from 'react';
import {
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  LogIn,
  MailCheck,
  RefreshCw,
  ShieldCheck,
  AlertCircle,
  CheckCircle2,
  Unlock,
  Trash2,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import { deleteDoc, doc, serverTimestamp, setDoc } from 'firebase/firestore';
import {
  FIREBASE_PROJECT_ID,
  OperationType,
  db,
  handleFirestoreError,
  registerWithEmail,
  resendVerificationEmail,
  sendResetPasswordEmail,
  signInWithEmail,
  signInWithGoogle,
} from '../firebase';
import { ADMIN_EMAIL } from '../data/menuData';
import {
  generateSaltHex,
  hashPasswordWithSalt,
  verifyPasswordWithSalt,
} from '../utils/passwordHash';

export interface AdminLockConfig {
  username: string;
  salt: string;
  passwordHash: string;
  updatedAt?: unknown;
}

function mapAuthErrorThai(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err);
  if (msg.includes('auth/operation-not-allowed')) {
    return `ระบบอีเมล/รหัสผ่านของ Firebase ยังไม่ถูกเปิดใช้งานใน Console — กรุณากด "เข้าสู่ระบบด้วย Google" ด้านบนเพื่อเข้าหลังร้านแล้วตั้งรหัสผ่านร้านค้าได้ทันทีครับ`;
  }
  if (
    msg.includes('auth/invalid-credential') ||
    msg.includes('auth/wrong-password') ||
    msg.includes('auth/user-not-found')
  ) {
    return 'อีเมลหรือรหัสผ่านไม่ถูกต้อง กรุณาตรวจสอบอีกครั้งครับ';
  }
  if (msg.includes('auth/email-already-in-use')) {
    return 'อีเมลนี้ถูกลงทะเบียนไว้แล้ว กรุณาเลือก "เข้าสู่ระบบ" หรือเข้าสู่ระบบด้วย Google ครับ';
  }
  if (msg.includes('auth/weak-password')) {
    return 'รหัสผ่านต้องมีความยาวอย่างน้อย 6 ตัวอักษรครับ';
  }
  if (msg.includes('auth/too-many-requests')) {
    return 'มีการทำรายการถี่เกินไป กรุณารอสักครู่แล้วลองใหม่อีกครั้งครับ';
  }
  if (msg.includes('auth/unauthorized-domain')) {
    const host =
      typeof window !== 'undefined' ? window.location.hostname : 'โดเมนนี้';
    return `โดเมน "${host}" ยังไม่ได้รับอนุญาตใน Firebase Console — กรุณาไปที่โปรเจกต์ ${FIREBASE_PROJECT_ID} > Authentication > Settings > Authorized domains แล้วเพิ่ม "${host}" ครับ`;
  }
  if (msg.includes('auth/popup-closed-by-user')) {
    return 'ปิดหน้าต่างเข้าสู่ระบบ Google ก่อนดำเนินการเสร็จสิ้น';
  }
  return msg;
}

export function SignedOutAuthPanel() {
  const [authTab, setAuthTab] = useState<'google' | 'owner_email'>('google');
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState(ADMIN_EMAIL);
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  const handleGoogleSignIn = async () => {
    setErrorMsg(null);
    setInfoMsg(null);
    setBusy(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      setErrorMsg(mapAuthErrorThai(err));
    } finally {
      setBusy(false);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);
    if (!email.trim() || password.length < 6) {
      setErrorMsg('กรุณากรอกอีเมลและรหัสผ่านอย่างน้อย 6 ตัวอักษร');
      return;
    }
    setBusy(true);
    try {
      if (mode === 'login') {
        await signInWithEmail(email, password);
      } else {
        await registerWithEmail(email, password);
        setInfoMsg(
          'สร้างบัญชีและส่งลิงก์ยืนยันไปที่อีเมลแล้ว กรุณากดยืนยันในกล่องจดหมายก่อนเข้าใช้งานหลังร้านครับ',
        );
      }
    } catch (err) {
      setErrorMsg(mapAuthErrorThai(err));
    } finally {
      setBusy(false);
    }
  };

  const handleForgotPassword = async () => {
    setErrorMsg(null);
    setInfoMsg(null);
    if (!email.trim()) {
      setErrorMsg('กรุณากรอกอีเมลก่อนกดลืมรหัสผ่านครับ');
      return;
    }
    setBusy(true);
    try {
      await sendResetPasswordEmail(email);
      setInfoMsg(`ส่งลิงก์ตั้งรหัสผ่านใหม่ไปที่ ${email.trim()} เรียบร้อยแล้ว`);
    } catch (err) {
      setErrorMsg(mapAuthErrorThai(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="py-6 max-w-md mx-auto space-y-5">
      <div className="text-center space-y-1.5">
        <h3 className="font-display text-lg font-bold text-zinc-900">
          เข้าสู่ระบบสำหรับเจ้าของร้าน
        </h3>
        <p className="text-xs text-zinc-500 leading-relaxed">
          ลูกค้าสั่งซื้อได้ทันทีโดยไม่ต้องใช้บัญชี Gmail (บิลที่สั่งจากเครื่องนี้จะแสดงให้อัตโนมัติ) · ส่วนเจ้าของร้านเข้าสู่ระบบด้านล่างเพื่อจัดการร้านค้าครับ
        </p>
      </div>

      <div className="grid grid-cols-2 gap-1 p-1 bg-zinc-100 rounded-lg">
        <button
          type="button"
          onClick={() => {
            setAuthTab('google');
            setErrorMsg(null);
            setInfoMsg(null);
          }}
          className={`py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
            authTab === 'google'
              ? 'bg-white text-zinc-900 shadow-sm'
              : 'text-zinc-600 hover:text-zinc-900'
          }`}
        >
          บัญชี Google (แนะนำ)
        </button>
        <button
          type="button"
          onClick={() => {
            setAuthTab('owner_email');
            setErrorMsg(null);
            setInfoMsg(null);
          }}
          className={`py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
            authTab === 'owner_email'
              ? 'bg-white text-zinc-900 shadow-sm'
              : 'text-zinc-600 hover:text-zinc-900'
          }`}
        >
          อีเมล + รหัสผ่าน Firebase
        </button>
      </div>

      {authTab === 'google' ? (
        <div className="space-y-3 text-center pt-1">
          <p className="text-xs text-zinc-600 leading-relaxed">
            กดเข้าสู่ระบบด้วย Google (สำหรับเจ้าของร้านใช้อีเมล {ADMIN_EMAIL} และสามารถตั้งรหัสผ่านล็อกหลังร้านเพิ่มได้ทันที)
          </p>
          <button
            type="button"
            onClick={handleGoogleSignIn}
            disabled={busy}
            className="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-zinc-900 rounded-lg hover:bg-zinc-800 transition-colors cursor-pointer min-h-[44px]"
          >
            <LogIn className="w-4 h-4" />
            <span>เข้าสู่ระบบด้วย Google</span>
          </button>
        </div>
      ) : (
        <form onSubmit={handleEmailSubmit} className="space-y-4">
          <div className="space-y-1">
            <label className="block text-xs font-medium text-zinc-700">
              อีเมลเจ้าของร้าน
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder={ADMIN_EMAIL}
              className="w-full px-3.5 py-2.5 text-sm bg-white border border-zinc-300 rounded-lg focus:outline-none focus:border-amber-700"
            />
          </div>

          <div className="space-y-1">
            <label className="block text-xs font-medium text-zinc-700">
              รหัสผ่าน (อย่างน้อย 6 ตัวอักษร)
            </label>
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="กรอกรหัสผ่าน"
                className="w-full pl-3.5 pr-10 py-2.5 text-sm bg-white border border-zinc-300 rounded-lg focus:outline-none focus:border-amber-700"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'ซ่อนรหัสผ่าน' : 'แสดงรหัสผ่าน'}
                className="absolute right-2.5 top-2.5 p-1 text-zinc-400 hover:text-zinc-700 cursor-pointer"
              >
                {showPassword ? (
                  <EyeOff className="w-4 h-4" />
                ) : (
                  <Eye className="w-4 h-4" />
                )}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={busy}
            className="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-amber-700 rounded-lg hover:bg-amber-800 disabled:opacity-60 transition-colors cursor-pointer min-h-[44px]"
          >
            <Lock className="w-4 h-4" />
            <span>
              {mode === 'login'
                ? 'เข้าสู่ระบบด้วยอีเมล'
                : 'ลงทะเบียนอีเมลครั้งแรก'}
            </span>
          </button>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <button
              type="button"
              onClick={() =>
                setMode((m) => (m === 'login' ? 'register' : 'login'))
              }
              className="text-zinc-700 hover:text-zinc-900 underline underline-offset-4 cursor-pointer"
            >
              {mode === 'login'
                ? 'ยังไม่มีบัญชีอีเมล? สมัครครั้งแรก'
                : 'มีบัญชีแล้ว? กลับไปเข้าสู่ระบบ'}
            </button>
            <button
              type="button"
              onClick={handleForgotPassword}
              disabled={busy}
              className="text-amber-800 hover:text-amber-900 underline underline-offset-4 cursor-pointer"
            >
              ลืมรหัสผ่าน?
            </button>
          </div>
        </form>
      )}

      {errorMsg && (
        <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800 flex items-start gap-2 leading-relaxed">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {infoMsg && (
        <div className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-start gap-2 leading-relaxed">
          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{infoMsg}</span>
        </div>
      )}
    </div>
  );
}

export function UnverifiedEmailBanner({
  user,
  onVerifiedRefresh,
}: {
  user: User;
  onVerifiedRefresh: () => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const handleResend = async () => {
    setBusy(true);
    try {
      await resendVerificationEmail();
      setMsg('ส่งอีเมลยืนยันตัวตนเรียบร้อยแล้ว กรุณาตรวจสอบกล่องจดหมายครับ');
    } catch (err) {
      setMsg(mapAuthErrorThai(err));
    } finally {
      setBusy(false);
    }
  };

  const handleRefresh = async () => {
    setBusy(true);
    try {
      await user.reload();
      await onVerifiedRefresh();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="p-4 rounded-xl border border-amber-300 bg-amber-50 space-y-3 text-xs text-amber-950">
      <div className="flex items-start gap-2">
        <MailCheck className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
        <div className="space-y-1">
          <p className="font-semibold">
            กรุณายืนยันอีเมล {user.email} ก่อนใช้งานสิทธิ์หลังร้าน
          </p>
          <p className="text-amber-800">
            ระบบความปลอดภัยกำหนดให้บัญชียืนยันอีเมลก่อนแก้ข้อมูลร้านค้า (หรือเข้าสู่ระบบด้วย Google เพื่อยืนยันทันที)
          </p>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={handleResend}
          disabled={busy}
          className="px-3 py-1.5 font-medium bg-white border border-amber-300 rounded-lg hover:bg-amber-100 cursor-pointer"
        >
          ส่งอีเมลยืนยันอีกครั้ง
        </button>
        <button
          type="button"
          onClick={handleRefresh}
          disabled={busy}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 font-semibold text-white bg-amber-700 rounded-lg hover:bg-amber-800 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`} />
          <span>ฉันยืนยันแล้ว (รีเฟรช)</span>
        </button>
      </div>
      {msg && <p className="text-amber-900 font-medium">{msg}</p>}
    </div>
  );
}

export function AdminLockGate({
  lockConfig,
  onUnlocked,
  onResetViaGoogle,
}: {
  lockConfig: AdminLockConfig;
  onUnlocked: () => void;
  onResetViaGoogle: () => Promise<void>;
}) {
  const [usernameInput, setUsernameInput] = useState(lockConfig.username);
  const [passwordInput, setPasswordInput] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleUnlockSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (
      usernameInput.trim().toLowerCase() !==
      lockConfig.username.trim().toLowerCase()
    ) {
      setErrorMsg('ชื่อผู้ใช้เจ้าของร้านไม่ถูกต้องครับ');
      return;
    }
    setBusy(true);
    try {
      const ok = await verifyPasswordWithSalt(
        passwordInput,
        lockConfig.salt,
        lockConfig.passwordHash,
      );
      if (!ok) {
        setErrorMsg('รหัสผ่านเจ้าของร้านไม่ถูกต้องครับ');
        return;
      }
      onUnlocked();
    } finally {
      setBusy(false);
    }
  };

  const handleResetByGoogle = async () => {
    setErrorMsg(null);
    setBusy(true);
    try {
      await signInWithGoogle();
      await onResetViaGoogle();
    } catch (err) {
      setErrorMsg(mapAuthErrorThai(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="py-8 max-w-md mx-auto space-y-5">
      <div className="text-center space-y-1.5">
        <div className="inline-flex items-center justify-center w-11 h-11 rounded-full bg-amber-50 border border-amber-200 text-amber-800 mx-auto">
          <Lock className="w-5 h-5" />
        </div>
        <h3 className="font-display text-lg font-bold text-zinc-900">
          กรอกรหัสผ่านเจ้าของร้านเพื่อเข้าหลังร้าน
        </h3>
        <p className="text-xs text-zinc-500">
          ป้องกันการเข้าถึงเมนูจัดการราคา ออเดอร์ และพิมพ์บิลโดยไม่ได้รับอนุญาต
        </p>
      </div>

      <form onSubmit={handleUnlockSubmit} className="space-y-4">
        <div className="space-y-1">
          <label className="block text-xs font-medium text-zinc-700">
            ชื่อผู้ใช้เจ้าของร้าน
          </label>
          <input
            type="text"
            required
            value={usernameInput}
            onChange={(e) => setUsernameInput(e.target.value)}
            className="w-full px-3.5 py-2.5 text-sm bg-white border border-zinc-300 rounded-lg focus:outline-none focus:border-amber-700"
          />
        </div>

        <div className="space-y-1">
          <label className="block text-xs font-medium text-zinc-700">
            รหัสผ่านเจ้าของร้าน
          </label>
          <div className="relative">
            <input
              type={showPass ? 'text' : 'password'}
              required
              autoFocus
              value={passwordInput}
              onChange={(e) => setPasswordInput(e.target.value)}
              placeholder="กรอกรหัสผ่านเพื่อปลดล็อก"
              className="w-full pl-3.5 pr-10 py-2.5 text-sm bg-white border border-zinc-300 rounded-lg focus:outline-none focus:border-amber-700"
            />
            <button
              type="button"
              onClick={() => setShowPass((v) => !v)}
              aria-label={showPass ? 'ซ่อนรหัสผ่าน' : 'แสดงรหัสผ่าน'}
              className="absolute right-2.5 top-2.5 p-1 text-zinc-400 hover:text-zinc-700 cursor-pointer"
            >
              {showPass ? (
                <EyeOff className="w-4 h-4" />
              ) : (
                <Eye className="w-4 h-4" />
              )}
            </button>
          </div>
        </div>

        {errorMsg && (
          <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800 flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        <button
          type="submit"
          disabled={busy}
          className="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-zinc-900 rounded-lg hover:bg-zinc-800 disabled:opacity-60 cursor-pointer min-h-[44px]"
        >
          <Unlock className="w-4 h-4" />
          <span>ปลดล็อกเข้าสู่ระบบหลังร้าน</span>
        </button>

        <div className="text-center pt-1">
          <button
            type="button"
            onClick={handleResetByGoogle}
            disabled={busy}
            className="text-xs text-amber-800 hover:text-amber-900 underline underline-offset-4 cursor-pointer"
          >
            ลืมรหัสผ่านหลังร้าน? ยืนยันตัวตน Google เพื่อล้างรหัสผ่าน
          </button>
        </div>
      </form>
    </div>
  );
}

export function OwnerPasswordManager({
  user,
  lockConfig,
  onLockConfigUpdated,
}: {
  user: User;
  lockConfig: AdminLockConfig | null;
  onLockConfigUpdated: (nextConfig: AdminLockConfig | null) => void;
}) {
  const [username, setUsername] = useState(
    lockConfig?.username || 'พี่นิดเดียว',
  );
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPasswords, setShowPasswords] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const handleSavePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!username.trim()) {
      setErrorMsg('กรุณาระบุชื่อผู้ใช้เจ้าของร้านครับ');
      return;
    }
    if (newPassword.length < 4) {
      setErrorMsg('รหัสผ่านใหม่ต้องมีอย่างน้อย 4 ตัวอักษรครับ');
      return;
    }
    if (newPassword !== confirmPassword) {
      setErrorMsg('รหัสผ่านใหม่และการยืนยันรหัสผ่านไม่ตรงกันครับ');
      return;
    }

    setBusy(true);
    try {
      if (lockConfig) {
        if (!currentPassword) {
          setErrorMsg('กรุณากรอกรหัสผ่านเดิมเพื่อยืนยันการแก้ไขรหัสผ่านครับ');
          setBusy(false);
          return;
        }
        const validOld = await verifyPasswordWithSalt(
          currentPassword,
          lockConfig.salt,
          lockConfig.passwordHash,
        );
        if (!validOld) {
          setErrorMsg('รหัสผ่านเดิมไม่ถูกต้องครับ');
          setBusy(false);
          return;
        }
      }

      const salt = generateSaltHex(16);
      const passwordHash = await hashPasswordWithSalt(newPassword, salt);
      const nextDoc: AdminLockConfig = {
        username: username.trim().slice(0, 80),
        salt,
        passwordHash,
      };

      await setDoc(doc(db, 'adminSecurity', 'lock'), {
        ...nextDoc,
        updatedAt: serverTimestamp(),
      });

      onLockConfigUpdated(nextDoc);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setSuccessMsg(
        lockConfig
          ? 'เปลี่ยนรหัสผ่านเจ้าของร้านเรียบร้อยแล้วครับ'
          : 'ตั้งรหัสผ่านเจ้าของร้านเรียบร้อยแล้วครับ ระบบจะถามรหัสผ่านนี้ทุกครั้งเมื่อเปิดเข้าหลังร้านในเซสชันใหม่',
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'adminSecurity/lock');
    } finally {
      setBusy(false);
    }
  };

  const handleRemoveLock = async () => {
    if (!lockConfig) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    if (!currentPassword) {
      setErrorMsg('กรุณากรอกรหัสผ่านเดิมก่อนยกเลิกการล็อกรหัสผ่านครับ');
      return;
    }
    setBusy(true);
    try {
      const validOld = await verifyPasswordWithSalt(
        currentPassword,
        lockConfig.salt,
        lockConfig.passwordHash,
      );
      if (!validOld) {
        setErrorMsg('รหัสผ่านเดิมไม่ถูกต้องครับ');
        setBusy(false);
        return;
      }
      await deleteDoc(doc(db, 'adminSecurity', 'lock'));
      onLockConfigUpdated(null);
      setCurrentPassword('');
      setSuccessMsg('ยกเลิกการล็อกด้วยรหัสผ่านเจ้าของร้านแล้ว');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, 'adminSecurity/lock');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="p-4 rounded-xl border border-zinc-200 bg-neutral-50 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <ShieldCheck className="w-5 h-5 text-emerald-700 shrink-0" />
          <div className="space-y-0.5 text-xs">
            <p className="font-semibold text-sm text-zinc-900">
              บัญชีเจ้าของร้าน: {user.email}
            </p>
            <p className="text-zinc-600">
              สถานะการล็อกหลังร้าน:{' '}
              <strong className="text-zinc-900">
                {lockConfig
                  ? `เปิดใช้งานแล้ว (ชื่อผู้ใช้: ${lockConfig.username})`
                  : 'ยังไม่ได้ตั้งรหัสผ่านล็อกหลังร้าน'}
              </strong>
            </p>
          </div>
        </div>
      </div>

      <form
        onSubmit={handleSavePassword}
        className="p-5 rounded-xl border border-zinc-200 bg-white space-y-4 max-w-lg"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-amber-700" />
            <h3 className="font-display text-base font-bold text-zinc-900">
              {lockConfig
                ? 'เปลี่ยนชื่อผู้ใช้ / รหัสผ่านเจ้าของร้าน'
                : 'ตั้งรหัสผ่านเจ้าของร้าน (สำหรับล็อกอินเข้าหลังร้าน)'}
            </h3>
          </div>
          <button
            type="button"
            onClick={() => setShowPasswords((v) => !v)}
            className="text-xs text-zinc-500 hover:text-zinc-900 cursor-pointer"
          >
            {showPasswords ? 'ซ่อนรหัสผ่าน' : 'แสดงรหัสผ่าน'}
          </button>
        </div>

        <div className="space-y-1">
          <label className="block text-xs font-medium text-zinc-700">
            ชื่อผู้ใช้เจ้าของร้าน (Username)
          </label>
          <input
            type="text"
            required
            maxLength={80}
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="เช่น พี่นิดเดียว หรือ admin"
            className="w-full px-3.5 py-2 text-sm bg-white border border-zinc-300 rounded-lg"
          />
        </div>

        {lockConfig && (
          <div className="space-y-1">
            <label className="block text-xs font-medium text-zinc-700">
              รหัสผ่านเดิม
            </label>
            <input
              type={showPasswords ? 'text' : 'password'}
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              placeholder="กรอกรหัสผ่านปัจจุบัน"
              className="w-full px-3.5 py-2 text-sm bg-white border border-zinc-300 rounded-lg"
            />
          </div>
        )}

        <div className="space-y-1">
          <label className="block text-xs font-medium text-zinc-700">
            รหัสผ่านใหม่ (อย่างน้อย 4 ตัวอักษร)
          </label>
          <input
            type={showPasswords ? 'text' : 'password'}
            required
            minLength={4}
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            placeholder="กรอกรหัสผ่านใหม่"
            className="w-full px-3.5 py-2 text-sm bg-white border border-zinc-300 rounded-lg"
          />
        </div>

        <div className="space-y-1">
          <label className="block text-xs font-medium text-zinc-700">
            ยืนยันรหัสผ่านใหม่
          </label>
          <input
            type={showPasswords ? 'text' : 'password'}
            required
            minLength={4}
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            placeholder="กรอกรหัสผ่านใหม่อีกครั้ง"
            className="w-full px-3.5 py-2 text-sm bg-white border border-zinc-300 rounded-lg"
          />
        </div>

        {errorMsg && (
          <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800 flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        {successMsg && (
          <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-start gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{successMsg}</span>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-3 pt-1">
          <button
            type="submit"
            disabled={busy}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-zinc-900 rounded-lg hover:bg-zinc-800 disabled:opacity-60 cursor-pointer"
          >
            <KeyRound className="w-4 h-4" />
            <span>
              {lockConfig ? 'บันทึกรหัสผ่านใหม่' : 'ตั้งรหัสผ่านบัญชีนี้'}
            </span>
          </button>

          {lockConfig && (
            <button
              type="button"
              disabled={busy}
              onClick={handleRemoveLock}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg hover:bg-red-100 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>ยกเลิกการล็อกรหัสผ่าน</span>
            </button>
          )}
        </div>
      </form>

      <p className="text-[11px] text-zinc-500 leading-relaxed max-w-lg">
        หมายเหตุ: รหัสผ่านหลังร้านจะถูกเข้ารหัสแบบ SHA-256 พร้อม Salt และจัดเก็บอย่างปลอดภัยในฐานข้อมูลของร้าน ({FIREBASE_PROJECT_ID})
      </p>
    </div>
  );
}
