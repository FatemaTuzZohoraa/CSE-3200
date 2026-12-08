import React, { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { ShieldCheck, GraduationCap } from "lucide-react";
import { apiFetch } from "../lib/api";
import {
  AuthLayout, AuthAlert, AuthSubmitButton, PasswordInput, inputClass,
} from "../components/AuthLayout";

/**
 * ResetPasswordPage  →  route: /reset-password
 *
 * Allows resetting with EduMail + 6-digit OTP (or legacy token query param).
 */
export const ResetPasswordPage = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const queryToken = searchParams.get("token") || "";

  const [email, setEmail]                     = useState("");
  const [otp, setOtp]                         = useState(queryToken);
  const [newPassword, setNewPassword]         = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [isSubmitting, setIsSubmitting]       = useState(false);
  const [error, setError]                     = useState("");
  const [success, setSuccess]                 = useState(false);

  const handleSubmit = async (e) => {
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
        body: JSON.stringify({
          email: email.trim() || undefined,
          otp: otp.trim(),
          newPassword,
        }),
      });
      setSuccess(true);
      setTimeout(() => navigate("/login", { replace: true }), 2200);
    } catch (err) {
      setError(err.message || "Could not reset password.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <AuthLayout
      title="Set a new password"
      subtitle="Enter the 6-digit OTP sent to your EduMail and choose a new password."
      footer={
        <Link to="/login" className="font-bold text-amber-800 hover:underline">
          ← Back to login
        </Link>
      }
    >
      {success ? (
        <div data-testid="reset-done" className="p-4 rounded-xl bg-amber-50 border border-amber-300 text-xs text-amber-950 space-y-2">
          <p className="font-bold">Password updated!</p>
          <p>Your password has been reset. Redirecting you to the login page...</p>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          <AuthAlert testId="reset-error">{error}</AuthAlert>

          {!queryToken && (
            <>
              <div>
                <label className="text-stone-700 font-semibold mb-1 block text-xs">RUET EduMail *</label>
                <div className="relative">
                  <GraduationCap className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-amber-700" />
                  <input
                    data-testid="reset-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="2203032@student.ruet.ac.bd"
                    className={`${inputClass} pl-9`}
                  />
                </div>
              </div>

              <div>
                <label className="text-stone-700 font-semibold mb-1 block text-xs">6-Digit OTP *</label>
                <input
                  data-testid="reset-otp"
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
            </>
          )}

          <div>
            <label className="text-stone-700 font-semibold mb-1 block text-xs">New Password *</label>
            <PasswordInput
              data-testid="reset-new-password"
              required
              minLength={6}
              autoComplete="new-password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="At least 6 characters"
            />
          </div>

          <div>
            <label className="text-stone-700 font-semibold mb-1 block text-xs">Confirm Password *</label>
            <PasswordInput
              data-testid="reset-confirm-password"
              required
              minLength={6}
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Repeat your new password"
            />
          </div>

          <AuthSubmitButton isSubmitting={isSubmitting} testId="reset-submit">
            <ShieldCheck className="w-4 h-4" />
            <span>Reset Password</span>
          </AuthSubmitButton>

          <p className="text-[11px] text-stone-500">
            Need a new OTP?{" "}
            <Link to="/forgot-password" className="text-amber-700 font-semibold hover:underline">
              Request one here
            </Link>
            .
          </p>
        </form>
      )}
    </AuthLayout>
  );
};
