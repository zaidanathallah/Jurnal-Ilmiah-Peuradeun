"use client";

import React, { useState } from "react";
import Link from "next/link";
import { BASE_PATH } from "@/lib/ojs-constants";
import { ResetPasswordFormClient } from "./ResetPasswordFormClient";

export function LostPasswordClient({ token }: { token?: string }) {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  if (token && token.trim().length > 0) {
    return <ResetPasswordFormClient token={token} />;
  }

  async function handleRequestReset(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/lost-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
        body: JSON.stringify({ email: email.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Unable to process password reset request.");
      } else {
        setSuccess(
          data.message ||
            "If an account matches that email address, an email has been sent with password reset instructions."
        );
      }
    } catch {
      setError("Network error while sending reset request.");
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
          <li className="current" aria-current="page">
            <span>Reset Password</span>
          </li>
        </ol>
      </nav>

      <h1>Reset Password</h1>

      <p>
        Enter your account email address below and an email will be sent with instructions on how
        to reset your password.
      </p>

      <form
        className="cmp_form lost_password"
        id="lostPasswordForm"
        onSubmit={handleRequestReset}
        role="form"
      >
        {error && (
          <div className="pkp_form_error" role="alert">
            {error}
          </div>
        )}
        {success && (
          <div className="pkp_form_success" role="status">
            {success}
          </div>
        )}

        <div className="fields">
          <div className="email">
            <label htmlFor="email">
              <span className="label">
                Registered user&apos;s email
                <span className="required" aria-hidden="true">
                  *
                </span>
                <span className="pkp_screen_reader">Required</span>
              </span>
              <input
                type="email"
                name="email"
                id="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                aria-required="true"
                autoComplete="email"
              />
            </label>
          </div>
          <div className="buttons">
            <button className="submit" type="submit" disabled={loading}>
              {loading ? "Sending..." : "Reset Password"}
            </button>
            <Link href={`${BASE_PATH}/user/register`} className="register">
              Register
            </Link>
          </div>
        </div>
      </form>
    </div>
  );
}
