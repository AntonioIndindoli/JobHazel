"use client";

import Image from "next/image";
import { useLayoutEffect, useRef, useState, type FormEvent } from "react";

import { AppIcon } from "./AppIcon";
import type { AuthStatus, Mode } from "../lib/types";

type AuthPanelProps = {
    mode: Mode;
    email: string;
    password: string;
    authStatus: AuthStatus;
    isSubmitting?: boolean;
    message: string;
    messageTone?: "error" | "success" | "info";
    canResendVerification?: boolean;
    onClose: () => void;
    onModeChange: (mode: Mode) => void;
    onEmailChange: (email: string) => void;
    onPasswordChange: (password: string) => void;
    onSubmit: (event: FormEvent) => void;
    onResendVerification?: () => void;
};

export function AuthPanel({
    mode,
    email,
    password,
    authStatus,
    isSubmitting = false,
    message,
    messageTone = "error",
    canResendVerification = false,
    onClose,
    onModeChange,
    onEmailChange,
    onPasswordChange,
    onSubmit,
    onResendVerification,
}: AuthPanelProps) {
    const [isPasswordVisible, setIsPasswordVisible] = useState(false);
    const dialogRef = useRef<HTMLDialogElement>(null);

    useLayoutEffect(() => {
        const dialog = dialogRef.current;
        dialog?.showModal();
        document.body.classList.add("auth-modal-open");
        return () => {
            dialog?.close();
            document.body.classList.remove("auth-modal-open");
        };
    }, []);

    const isChecking = authStatus === "checking" || isSubmitting;
    const pendingLabel = isSubmitting
        ? { login: "Signing in…", signup: "Creating account…", forgot: "Sending reset code…", reset: "Resetting password…", verify: "Verifying…" }[mode]
        : "Checking session…";

    function changeMode(nextMode: Mode) {
        if (isChecking) return;
        setIsPasswordVisible(false);
        onModeChange(nextMode);
    }

    return (
        <dialog ref={dialogRef} className="auth-modal-backdrop" aria-labelledby="auth-title"
            onCancel={event => { event.preventDefault(); if (!isSubmitting) onClose(); }}
            onMouseDown={() => { if (!isSubmitting) onClose(); }}>
            <section
                className="auth-panel"
                onMouseDown={(event) => event.stopPropagation()}
            >
                <button type="button" className="auth-close" aria-label="Close" disabled={isSubmitting} onClick={onClose}>
                    <AppIcon name="x" size={20} />
                </button>
                <div className="auth-brand">
                <Image
                    src="/JobHazelIcon.png"
                    alt=""
                    width={42}
                    height={42}
                    priority
                />
                    <span>JobHazel</span>
                </div>
                <div className="auth-heading">
                    <h2 id="auth-title">{{ signup: "Start your job search", login: "Welcome back", forgot: "Reset your password", reset: "Choose a new password", verify: "Check your inbox" }[mode]}</h2>
                    <p>{{ signup: "Create your free workspace in a few seconds.", login: "Sign in to pick up where you left off.", forgot: "We’ll email you a recovery code.", reset: "Enter your recovery code and a new password.", verify: "Enter the code from your email to activate your account." }[mode]}</p>
                </div>
                {(mode === "signup" || mode === "login") && <div className="auth-tabs" role="tablist" aria-label="Account action">
                    <button
                        type="button"
                        className={mode === "signup" ? "active" : ""}
                        role="tab"
                        disabled={isChecking}
                        aria-selected={mode === "signup"}
                        onClick={() => changeMode("signup")}
                    >
                        Create account
                    </button>
                    <button
                        type="button"
                        className={mode === "login" ? "active" : ""}
                        role="tab"
                        disabled={isChecking}
                        aria-selected={mode === "login"}
                        onClick={() => changeMode("login")}
                    >
                        Sign in
                    </button>
                </div>}
                {mode === "verify" ? (
                    <form className="auth-form auth-verification" onSubmit={onSubmit}>
                        <div className="auth-verification-recipient" id="auth-verification-help">
                            <span>We sent a six-digit code to</span>
                            <strong>{email}</strong>
                        </div>
                        <label>
                            <span>Verification code</span>
                            <input className="auth-code-input" name="otp" type="text" inputMode="numeric" autoComplete="one-time-code" aria-describedby="auth-verification-help" placeholder="000000" pattern="[0-9]{6}" maxLength={6} autoFocus required />
                        </label>
                        <button type="submit" className="auth-submit" disabled={isChecking}>
                            {isChecking && <span className="auth-spinner" aria-hidden="true" />}
                            {isChecking ? pendingLabel : "Verify email"}
                            {!isChecking && <AppIcon name="arrow-right" size={18} />}
                        </button>
                        {message && <p className={`auth-message ${messageTone}`} role="status">{message}</p>}
                        {onResendVerification && <div className="auth-verification-resend">
                            <p>Didn’t get a code? Check your spam folder.</p>
                            <button type="button" className="auth-text-action" disabled={isChecking} onClick={onResendVerification}>Resend verification email</button>
                        </div>}
                        <button type="button" className="auth-back" disabled={isChecking} onClick={() => changeMode("login")}>Back to sign in</button>
                    </form>
                ) : <form onSubmit={onSubmit} className="auth-form">
                    {<label>
                        <span>Email address</span>
                        <input
                            type="email"
                            placeholder="you@example.com"
                            value={email}
                            onChange={(event) => onEmailChange(event.target.value)}
                            autoComplete="email"
                            autoFocus
                            required
                        />
                    </label>}
                    {mode === "reset" && <label><span>Recovery code</span><input name="otp" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required /></label>}
                    {mode !== "forgot" && <div className="auth-field">
                        <label htmlFor="auth-password">{mode === "reset" ? "New password" : "Password"}</label>
                        <span className="auth-password-control">
                            <input
                                id="auth-password"
                                type={isPasswordVisible ? "text" : "password"}
                                placeholder={mode === "signup" || mode === "reset" ? "Create a password" : "Enter your password"}
                                value={password}
                                onChange={(event) => onPasswordChange(event.target.value)}
                                autoComplete={mode === "signup" || mode === "reset" ? "new-password" : "current-password"}
                                required
                            />
                            <button
                                type="button"
                                className="auth-password-toggle"
                                aria-label={isPasswordVisible ? "Hide password" : "Show password"}
                                aria-controls="auth-password"
                                aria-pressed={isPasswordVisible}
                                onClick={() => setIsPasswordVisible((isVisible) => !isVisible)}
                            >
                                <AppIcon name={isPasswordVisible ? "view-off" : "view"} size={19} />
                            </button>
                        </span>
                    </div>}
                    {mode === "login" && <button type="button" className="auth-text-action" disabled={isChecking} onClick={() => changeMode("forgot")}>Forgot password?</button>}
                    {mode === "signup" && <div className="auth-agreement">
                        <input id="terms-accepted" name="termsAccepted" type="checkbox" required disabled={isChecking} />
                        <label htmlFor="terms-accepted">
                            I agree to the <a href="/terms" target="_blank" rel="noopener noreferrer">Terms of Use</a> and have read the <a href="/privacy" target="_blank" rel="noopener noreferrer">Privacy Policy</a>.
                        </label>
                    </div>}
                    <button className="auth-submit" disabled={isChecking}>
                        {isChecking && <span className="auth-spinner" aria-hidden="true" />}
                        {isChecking ? pendingLabel : { signup: "Create my account", login: "Sign in", forgot: "Send reset code", reset: "Reset password" }[mode]}
                        {!isChecking && <AppIcon name="arrow-right" size={18} />}
                    </button>
                    {message && <p className={`auth-message ${messageTone}`} role="status">{message}</p>}
                    {canResendVerification && onResendVerification && <button type="button" className="auth-text-action auth-resend" disabled={isChecking} onClick={onResendVerification}>Resend verification email</button>}
                </form>}
                <p className="auth-progress" role="status" aria-live="polite">{isChecking ? `${pendingLabel} This may take a moment.` : ""}</p>
                {(mode === "forgot" || mode === "reset") && <button type="button" className="auth-back" disabled={isChecking} onClick={() => changeMode("login")}>Back to sign in</button>}
                {mode !== "signup" && <p className="auth-terms">
                    <a href="/privacy" target="_blank" rel="noopener noreferrer">Privacy Policy</a> · <a href="/terms" target="_blank" rel="noopener noreferrer">Terms of Use</a>
                </p>}
            </section>
        </dialog>
    );
}
