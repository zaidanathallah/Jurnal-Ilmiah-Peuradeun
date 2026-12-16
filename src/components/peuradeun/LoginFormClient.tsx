"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BASE_PATH } from "@/lib/ojs-constants";

export function LoginFormClient({ nextPath }: { nextPath?: string }) {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [remember, setRemember] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
        body: JSON.stringify({
          username: username.trim(),
          password,
          remember,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Invalid username, email, or password.");
        setLoading(false);
        return;
      }

      const safeNext =
        nextPath && nextPath.startsWith(BASE_PATH) ? nextPath : `${BASE_PATH}/submissions`;
      router.push(safeNext);
      router.refresh();
    } catch {
      setError("Network error occurred while signing in. Please try again.");
      setLoading(false);
    }
  }

  return (
    <div className="page page_login">
      <nav className="cmp_breadcrumbs" role="navigation" aria-label="You are here:">
        <ol>
          <li>
            <Link href={BASE_PATH}>Home</Link>
            <span className="separator">/</span>
          </li>
          <li className="current" aria-current="page">
            <span>Login</span>
          </li>
        </ol>
      </nav>

      <h1>Login</h1>

      <p>
        Required fields are marked with an asterisk:{" "}
        <abbr className="required" title="required">
          *
        </abbr>
      </p>

      <form className="cmp_form cmp_form login" id="login" onSubmit={handleSubmit} role="form">
        {error && (
          <div className="pkp_form_error" role="alert">
            {error}
          </div>
        )}

        <fieldset className="fields">
          <legend className="pkp_screen_reader">Login</legend>

          <div className="username">
            <label htmlFor="username">
              <span className="label">
                Username or Email
                <span className="required" aria-hidden="true">
                  *
                </span>
                <span className="pkp_screen_reader">Required</span>
              </span>
              <input
                type="text"
                name="username"
                id="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                required
                aria-required="true"
                autoComplete="username"
              />
            </label>
          </div>

          <div className="password">
            <label htmlFor="password">
              <span className="label">
                Password
                <span className="required" aria-hidden="true">
                  *
                </span>
                <span className="pkp_screen_reader">Required</span>
              </span>
              <input
                type="password"
                name="password"
                id="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                maxLength={128}
                required
                aria-required="true"
                autoComplete="current-password"
              />
              <Link href={`${BASE_PATH}/login/lostPassword`}>Forgot your password?</Link>
            </label>
          </div>

          <div className="remember checkbox">
            <label htmlFor="remember">
              <input
                type="checkbox"
                name="remember"
                id="remember"
                checked={remember}
                onChange={(e) => setRemember(e.target.checked)}
              />
              <span className="label">Keep me logged in</span>
            </label>
          </div>

          <div className="buttons">
            <button className="submit" type="submit" disabled={loading}>
              {loading ? "Logging in..." : "Login"}
            </button>
            <Link href={`${BASE_PATH}/user/register`} className="register">
              Register
            </Link>
          </div>
        </fieldset>
      </form>
    </div>
  );
}
