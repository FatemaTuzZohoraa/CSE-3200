import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { KeyRound, GraduationCap, ShieldCheck, MailCheck } from "lucide-react";
import { apiFetch } from "../lib/api";
import {
  AuthLayout, AuthAlert, AuthSubmitButton, PasswordInput, inputClass,
} from "../components/AuthLayout";

/**
 * ForgotPasswordPage  →  route: /forgot-password
 *
 * Step 1: Enter RUET EduMail to receive a 6-digit OTP.
 * Step 2: Enter the OTP from EduMail + new password to reset immediately.
 */
export const ForgotPasswordPage = () => {
  const navigate = useNavigate();

  const [step, setStep]                       = useState("request"); // "request" | "verify" | "done"
  const [email, setEmail]                     = useState("");
  const [otp, setOtp]                         = useState("");
  const [newPassword, setNewPassword]         = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [previewUrl, setPreviewUrl]           = useState("");
  const [infoMsg, setInfoMsg]                 = useState("");
  const [error, setError]                     = useState("");
  const [isSubmitting, setIsSubmitting]       = useState(false);

  const handleRequestOtp = async (e) => {
    e.preventDefault();
    setIsSubmitting(true);
    setError("");
    setPreviewUrl("");
    try {
      const data = await apiFetch("/api/auth/forgot-password", {
        method: "POST",
        body: JSON.stringify({ email: email.trim() }),
      });
      setInfoMsg(data.message);
      if (data.email_preview_url) setPreviewUrl(data.email_preview_url);
      setStep("verify");
    } catch (err) {
      setError(err.message || "Something went wrong.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleResetWithOtp = async (e) => {
    e.preventDefault();
    setError("");

    if (newPassword !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setIsSubmitting(true);
    try {
      await apiFetch("/api/auth/reset-password", {
        method: "POST",
        body: JSON.stringify({ email, otp: otp.trim(), newPassword }),
      });
      setStep("done");
      setTimeout(() => navigate("/login", { replace: true }), 2200);
    } catch (err) {
      setError(err.message || "Invalid or expired OTP.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <AuthLayout
      title={step === "verify" ? "Enter your OTP" : "Forgot your password?"}
      subtitle={
        step === "verify"
          ? `We sent a 6-digit OTP to ${email}.`
          : "Enter your RUET EduMail and we'll send a 6-digit OTP."
      }
      footer={
        <>
          Remembered it?{" "}
          <Link to="/login" className="font-bold text-amber-800 hover:underline">
            Back to login
          </Link>
        </>
      }
    >
      {step === "done" ? (
        <div data-testid="forgot-done" className="p-4 rounded-xl bg-amber-50 border border-amber-300 text-xs text-amber-950 space-y-2">
          <p className="font-bold">Password updated!</p>
          <p>Your password has been reset. Redirecting you to the login page...</p>
        </div>
      ) : step === "request" ? (
        <form onSubmit={handleRequestOtp} className="space-y-4">
          <AuthAlert testId="forgot-error">{error}</AuthAlert>

          <div>
            <label className="text-stone-700 font-semibold mb-1 block text-xs">
              RUET EduMail
            </label>
            <div className="relative">
              <GraduationCap className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-amber-700" />
              <input
                data-testid="forgot-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="2203032@student.ruet.ac.bd"
                className={`${inputClass} pl-9`}
              />
            </div>
          </div>

          <AuthSubmitButton isSubmitting={isSubmitting} testId="forgot-submit">
            <KeyRound className="w-4 h-4" />
            <span>Send OTP to EduMail</span>
          </AuthSubmitButton>

          <p className="text-[11px] text-stone-500 leading-relaxed">
            A 6-digit OTP valid for <strong>15 minutes</strong> will be sent to your EduMail.
          </p>
        </form>
      ) : (
        <form onSubmit={handleResetWithOtp} className="space-y-4">
          <AuthAlert testId="forgot-error">{error}</AuthAlert>

          <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-300 text-xs text-amber-950 space-y-1">
            <p className="font-bold flex items-center gap-1.5">
              <MailCheck className="w-4 h-4 text-amber-700" />
              <span>OTP Sent</span>
            </p>
            <p>{infoMsg}</p>
          </div>

          {previewUrl && (
            <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-300 text-xs text-amber-950 space-y-1.5">
              <p className="font-bold">Open Test Email Inbox</p>
              <a
                href={previewUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-block font-bold text-amber-800 underline hover:text-amber-900 break-all"
              >
                Click here to view your OTP email →
              </a>
            </div>
          )}

          <div>
            <label className="text-stone-700 font-semibold mb-1 block text-xs">
              6-Digit OTP *
            </label>
            <input
              data-testid="forgot-otp"
              type="text"
              inputMode="numeric"
              maxLength={6}
              required
              value={otp}
              onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
              placeholder="123456"
              className={`${inputClass} font-mono tracking-[0.35em] text-center text-base font-bold`}
            />
          </div>

          <div>
            <label className="text-stone-700 font-semibold mb-1 block text-xs">
              New Password *
            </label>
            <PasswordInput
              data-testid="forgot-new-password"
              required
              minLength={6}
              autoComplete="new-password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="At least 6 characters"
            />
          </div>

          <div>
            <label className="text-stone-700 font-semibold mb-1 block text-xs">
              Confirm Password *
            </label>
            <PasswordInput
              data-testid="forgot-confirm-password"
              required
              minLength={6}
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Repeat your new password"
            />
          </div>

          <AuthSubmitButton isSubmitting={isSubmitting} testId="forgot-reset-submit">
            <ShieldCheck className="w-4 h-4" />
            <span>Reset Password</span>
          </AuthSubmitButton>

          <div className="flex items-center justify-between text-[11px] text-stone-500 pt-1">
            <button
              type="button"
              onClick={() => {
                setStep("request");
                setOtp("");
                setError("");
                setPreviewUrl("");
              }}
              className="text-amber-700 font-semibold hover:underline"
            >
              Use a different email
            </button>
            <button
              type="button"
              onClick={handleRequestOtp}
              disabled={isSubmitting}
              className="text-amber-700 font-semibold hover:underline disabled:opacity-50"
            >
              Resend OTP
            </button>
          </div>
        </form>
      )}
    </AuthLayout>
  );
};
