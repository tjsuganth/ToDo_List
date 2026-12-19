'use client';

import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { SignInWithFreebuff } from '@freebuff/auth/react';

/** Shown instead of the app when sign-in is on and the visitor is signed out. */
export function SignedOutScreen({ kind = 'freebuff' }: { kind?: 'freebuff' | 'github' | 'local' }) {
  const pathname = usePathname();
  const [returnTo, setReturnTo] = useState(pathname || '/');
  const [errorCode, setErrorCode] = useState('');

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const error = params.get('signin_error') || '';
    setErrorCode(error);
    // Keep the return path, but drop the error flag so it does not come back after sign-in.
    params.delete('signin_error');
    const query = params.toString();
    setReturnTo(`${window.location.pathname}${query ? `?${query}` : ''}`);
  }, [pathname]);

  const isGithub = kind === 'github';
  const errorText = !errorCode
    ? ''
    : errorCode === 'token'
      ? 'Sign-in did not finish. The app could not get a key from GitHub. Check the GitHub client secret in Vercel.'
      : errorCode === 'state'
        ? 'Sign-in did not finish. The browser did not send the login cookie back. Try again from the sign-in button.'
        : 'Sign-in did not finish. A server error stopped it. Try again.';

  return (
    <main className="signed-out">
      <section className="signed-out-card" aria-labelledby="signed-out-title">
        <p className="brand signed-out-brand" aria-hidden="true">
          to-do<span className="brand-dot">.</span>
        </p>
        <p className="brand-tagline">a quiet place for your day</p>

        <h1 id="signed-out-title">Your own private list.</h1>
        <p className="signed-out-text">
          Sign in to keep your tasks, reminders and calendar in one quiet place. Only you can see
          your list.
        </p>

        {isGithub ? (
          <a
            className="btn btn-primary btn-block signin-btn"
            href={`/auth/github/login?returnTo=${encodeURIComponent(returnTo)}`}
          >
            Sign in with GitHub
          </a>
        ) : (
          <SignInWithFreebuff className="btn btn-primary btn-block signin-btn" returnTo={returnTo}>
            Sign in with Freebuff
          </SignInWithFreebuff>
        )}

        {errorText ? (
          <p className="signed-out-error" role="alert">
            {errorText}
          </p>
        ) : null}

        <p className="signed-out-note">
          {isGithub
            ? 'Sign-in uses your GitHub account. No new password to remember.'
            : 'Sign-in uses your Freebuff account (Google, GitHub or Apple). No new password to remember.'}
        </p>
      </section>
    </main>
  );
}
