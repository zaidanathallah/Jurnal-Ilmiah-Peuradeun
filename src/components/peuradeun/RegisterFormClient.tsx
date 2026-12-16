"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BASE_PATH } from "@/lib/ojs-constants";
import { OJS_COUNTRIES } from "@/lib/ojs-countries";

export function RegisterFormClient() {
  const router = useRouter();
  const [givenName, setGivenName] = useState("");
  const [familyName, setFamilyName] = useState("");
  const [affiliation, setAffiliation] = useState("");
  const [country, setCountry] = useState("");
  const [email, setEmail] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [repeatPassword, setRepeatPassword] = useState("");
  const [privacyConsent, setPrivacyConsent] = useState(false);
  const [emailConsent, setEmailConsent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (password !== repeatPassword) {
      setError("The passwords entered do not match.");
      return;
    }
    if (!privacyConsent) {
      setError("You must agree to have your data collected and stored according to the privacy statement.");
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
        body: JSON.stringify({
          givenName: givenName.trim(),
          familyName: familyName.trim(),
          affiliation: affiliation.trim(),
          country: country.trim(),
          email: email.trim(),
          username: username.trim().toLowerCase(),
          password,
          repeatPassword,
          privacyConsent,
          emailConsent,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Registration failed. Please check all required fields.");
        setLoading(false);
        return;
      }

      router.push(`${BASE_PATH}/submissions`);
      router.refresh();
    } catch {
      setError("Network error during registration. Please try again.");
      setLoading(false);
    }
  }

  return (
    <div className="page page_register">
      <nav className="cmp_breadcrumbs" role="navigation" aria-label="You are here:">
        <ol>
          <li>
            <Link href={BASE_PATH}>Home</Link>
            <span className="separator">/</span>
          </li>
          <li className="current" aria-current="page">
            <span>Register</span>
          </li>
        </ol>
      </nav>

      <h1>Register</h1>

      <p>
        Required fields are marked with an asterisk:{" "}
        <abbr className="required" title="required">
          *
        </abbr>
      </p>

      <form className="cmp_form register" id="register" onSubmit={handleSubmit} role="form">
        {error && (
          <div id="formErrors" role="alert">
            <div className="pkp_form_error">{error}</div>
          </div>
        )}

        <fieldset className="identity">
          <legend>Profile</legend>
          <div className="fields">
            <div className="given_name">
              <label htmlFor="givenName">
                <span className="label">
                  Given Name
                  <span className="required" aria-hidden="true">
                    *
                  </span>
                  <span className="pkp_screen_reader">Required</span>
                </span>
                <input
                  type="text"
                  name="givenName"
                  autoComplete="given-name"
                  id="givenName"
                  value={givenName}
                  onChange={(e) => setGivenName(e.target.value)}
                  maxLength={255}
                  required
                  aria-required="true"
                />
              </label>
            </div>

            <div className="family_name">
              <label htmlFor="familyName">
                <span className="label">Family Name</span>
                <input
                  type="text"
                  name="familyName"
                  autoComplete="family-name"
                  id="familyName"
                  value={familyName}
                  onChange={(e) => setFamilyName(e.target.value)}
                  maxLength={255}
                />
              </label>
            </div>

            <div className="affiliation">
              <label htmlFor="affiliation">
                <span className="label">
                  Affiliation
                  <span className="required" aria-hidden="true">
                    *
                  </span>
                  <span className="pkp_screen_reader">Required</span>
                </span>
                <input
                  type="text"
                  name="affiliation"
                  autoComplete="organization"
                  id="affiliation"
                  value={affiliation}
                  onChange={(e) => setAffiliation(e.target.value)}
                  required
                  aria-required="true"
                />
              </label>
            </div>

            <div className="country">
              <label htmlFor="country">
                <span className="label">
                  Country
                  <span className="required" aria-hidden="true">
                    *
                  </span>
                  <span className="pkp_screen_reader">Required</span>
                </span>
                <select
                  name="country"
                  id="country"
                  autoComplete="country-name"
                  value={country}
                  onChange={(e) => setCountry(e.target.value)}
                  required
                  aria-required="true"
                >
                  <option value=""></option>
                  {OJS_COUNTRIES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </div>
        </fieldset>

        <fieldset className="login">
          <legend>Login</legend>
          <div className="fields">
            <div className="email">
              <label htmlFor="email">
                <span className="label">
                  Email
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
                  maxLength={90}
                  required
                  aria-required="true"
                  autoComplete="email"
                />
              </label>
            </div>

            <div className="username">
              <label htmlFor="username">
                <span className="label">
                  Username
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
                  maxLength={32}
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
                  maxLength={32}
                  required
                  aria-required="true"
                  autoComplete="new-password"
                />
              </label>
            </div>

            <div className="password">
              <label htmlFor="password2">
                <span className="label">
                  Repeat password
                  <span className="required" aria-hidden="true">
                    *
                  </span>
                  <span className="pkp_screen_reader">Required</span>
                </span>
                <input
                  type="password"
                  name="password2"
                  id="password2"
                  value={repeatPassword}
                  onChange={(e) => setRepeatPassword(e.target.value)}
                  maxLength={32}
                  required
                  aria-required="true"
                  autoComplete="new-password"
                />
              </label>
            </div>
          </div>
        </fieldset>

        <fieldset className="consent">
          <legend className="pkp_screen_reader">Privacy Options</legend>
          <div className="fields">
            <div className="optin optin-privacy">
              <label htmlFor="privacyConsent">
                <input
                  type="checkbox"
                  id="privacyConsent"
                  name="privacyConsent"
                  checked={privacyConsent}
                  onChange={(e) => setPrivacyConsent(e.target.checked)}
                />
                Yes, I agree to have my data collected and stored according to the{" "}
                <Link href={`${BASE_PATH}/about/privacy`} target="_blank">
                  privacy statement
                </Link>
                .
              </label>
            </div>
          </div>
          <div className="fields">
            <div className="optin optin-email">
              <label htmlFor="emailConsent">
                <input
                  type="checkbox"
                  id="emailConsent"
                  name="emailConsent"
                  checked={emailConsent}
                  onChange={(e) => setEmailConsent(e.target.checked)}
                />
                Yes, I would like to be notified of new publications and announcements.
              </label>
            </div>
          </div>
        </fieldset>

        <div className="buttons">
          <button className="submit" type="submit" disabled={loading}>
            {loading ? "Registering..." : "Register"}
          </button>
          <Link href={`${BASE_PATH}/login`} className="login">
            Login
          </Link>
        </div>
      </form>
    </div>
  );
}
