"use client";

import React, { useState } from "react";
import Link from "next/link";
import { BASE_PATH } from "@/lib/ojs-constants";

export function ResetPasswordFormClient({
  token,
  initialInvalidError,
}: {
  token?: string;
  initialInvalidError?: string | null;
}) {
  const [password, setPassword] = useState("");
  const [repeatPassword, setRepeatPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(initialInvalidError || null);
  const [success, setSuccess] = useState<string | null>(null);

  const hasUsableToken = Boolean(token && token.trim().length >= 32 && !initialInvalidError);

  async function handleResetSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    if (password !== repeatPassword) {
      setError("The passwords entered do not match.");
      return;
    }
    setLoading(true);
    try {
      const res = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
        body: JSON.stringify({
          token,
          password,
          repeatPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Reset token is invalid or has expired.");
      } else {
        setSuccess(
          data.message ||
            "Your password has been updated successfully. You may now log in with your new password."
        );
        setPassword("");
        setRepeatPassword("");
      }
    } catch {
      setError("Network error while resetting password.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="page page_lost_password">
      <nav className="cmp_breadcrumbs" role="navigation" aria-label="You are here:">
        <ol>
          <li>
            <Link href={BASE_PATH}>Home</Link>
            <span className="separator">/</span>
          </li>
          <li>
            <Link href={`${BASE_PATH}/login`}>Login</Link>
            <span className="separator">/</span>
          </li>
          <li className="current" aria-current="page">
            <span>Reset Password</span>
          </li>
        </ol>
      </nav>

      <h1>Reset Password</h1>

      {!hasUsableToken && !success ? (
        <div className="cmp_form">
          <div className="pkp_form_error" role="alert">
            {initialInvalidError ||
              error ||
              "This password reset link is missing, invalid, or has expired."}
          </div>
          <p>
            Password reset links remain valid for 1 hour and can only be used once. You can
            request a new link or return to the login page below.
          </p>
          <p style={{ display: "flex", gap: "16px", alignItems: "center", marginTop: "12px" }}>
            <Link
              href={`${BASE_PATH}/login/lostPassword`}
              style={{
                display: "inline-block",
                padding: "0 1em",
                height: "30px",
                lineHeight: "30px",
                background: "#eeeeee",
                border: "1px solid #dddddd",
                borderRadius: "3px",
                fontFamily: "var(--jip-f-display)",
                fontSize: "13px",
                fontWeight: 700,
                color: "#4b7d92",
                textDecoration: "none",
              }}
            >
              Request New Reset Link
            </Link>
            <Link
              href={`${BASE_PATH}/login`}
              style={{
                fontFamily: "var(--jip-f-display)",
                fontSize: "13px",
                color: "#008080",
                textDecoration: "underline",
              }}
            >
              Back to Login
            </Link>
          </p>
        </div>
      ) : (
        <>
          <p>Enter your new account password below.</p>
          <form
            className="cmp_form lost_password"
            id="resetPasswordConfirmForm"
            onSubmit={handleResetSubmit}
            role="form"
          >
            {error && (
              <div className="pkp_form_error" role="alert">
                {error}
              </div>
            )}
            {success && (
              <div className="pkp_form_success" role="status">
                {success}{" "}
                <Link href={`${BASE_PATH}/login`} style={{ fontWeight: 700, marginLeft: "6px" }}>
                  Login now
                </Link>
              </div>
            )}

            {!success && (
              <div className="fields">
                <div className="password">
                  <label htmlFor="newPassword">
                    <span className="label">
                      New Password
                      <span className="required" aria-hidden="true">
                        *
                      </span>
                      <span className="pkp_screen_reader">Required</span>
                    </span>
                    <input
                      type="password"
                      id="newPassword"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      minLength={8}
                      required
                      aria-required="true"
                      autoComplete="new-password"
                    />
                  </label>
                </div>
                <div className="password">
                  <label htmlFor="repeatNewPassword">
                    <span className="label">
                      Repeat password
                      <span className="required" aria-hidden="true">
                        *
                      </span>
                      <span className="pkp_screen_reader">Required</span>
                    </span>
                    <input
                      type="password"
                      id="repeatNewPassword"
                      value={repeatPassword}
                      onChange={(e) => setRepeatPassword(e.target.value)}
                      minLength={8}
                      required
                      aria-required="true"
                      autoComplete="new-password"
                    />
                  </label>
                </div>
                <div className="buttons">
                  <button className="submit" type="submit" disabled={loading}>
                    {loading ? "Saving..." : "Reset Password"}
                  </button>
                  <Link href={`${BASE_PATH}/login`} className="register">
                    Login
                  </Link>
                </div>
              </div>
            )}
          </form>
        </>
      )}
    </div>
  );
}
