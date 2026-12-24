"use client";

import { useState, type FormEvent } from "react";

import { Button } from "@/components/primitives";

/**
 * The sign-in form, for a deployment with no accounts to sign in to.
 *
 * It only replies to what was typed. Nothing is sent to the server or stored.
 * The password replies take turns, in order, one per submit.
 */
const PASSWORD_REPLIES = [
  "you sure can type",
  "really? that's your password?",
  "better luck next time",
];

export function SignInForm() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [replies, setReplies] = useState<string[]>([]);
  const [turn, setTurn] = useState(0);

  function onSubmit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    const next: string[] = [];
    if (email !== "") next.push("wow nice email!");
    if (password !== "") {
      next.push(PASSWORD_REPLIES[turn % PASSWORD_REPLIES.length]!);
      setTurn(turn + 1);
    }
    setReplies(next);
  }

  return (
    <form onSubmit={onSubmit} className="flex w-full max-w-[400px] flex-col gap-4">
      <label className="flex flex-col gap-1.5">
        <span className="text-body text-secondary">Email</span>
        <input
          type="email"
          name="email"
          autoComplete="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          className="h-10 rounded-compact border border-[var(--yt-10-percent-layer)] bg-transparent px-3 text-body text-primary outline-none focus:border-[rgb(28,98,185)]"
        />
      </label>

      <label className="flex flex-col gap-1.5">
        <span className="text-body text-secondary">Password</span>
        <input
          type="password"
          name="password"
          autoComplete="current-password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          className="h-10 rounded-compact border border-[var(--yt-10-percent-layer)] bg-transparent px-3 text-body text-primary outline-none focus:border-[rgb(28,98,185)]"
        />
      </label>

      {replies.length === 0 ? null : (
        // `role="alert"` so the reply is announced rather than only shown.
        <div role="alert" data-signin-error="" className="text-body text-[var(--yt-static-brand-red)]">
          {replies.map((reply) => (
            <p key={reply}>{reply}</p>
          ))}
        </div>
      )}

      <Button type="submit" variant="filled" palette="callToAction">
        Sign in
      </Button>
    </form>
  );
}
