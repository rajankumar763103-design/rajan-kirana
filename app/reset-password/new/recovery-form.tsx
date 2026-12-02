"use client";

import { useActionState } from "react";
import { clearLocalSession } from "../../_offline/bridge";
import { completeRecovery } from "../../_supabase/recovery";

export default function RecoveryForm({ hindi }: { hindi: boolean }) {
  const [state, submit, pending] = useActionState(
    async (_previous: { ok: boolean } | null, form: FormData) => {
      const token = new URLSearchParams(location.hash.slice(1)).get(
        "token_hash",
      );
      if (!token || form.get("password") !== form.get("confirm"))
        return { ok: false };
      form.set("token_hash", token);
      await clearLocalSession("login");
      return completeRecovery(form);
    },
    null,
  );
  return (
    <form action={submit} className="auth-form">
      <label htmlFor="new-password">
        {hindi ? "नया पासवर्ड" : "New password"}
      </label>
      <input
        id="new-password"
        name="password"
        autoComplete="new-password"
        type="password"
        required
        minLength={12}
        maxLength={128}
      />
      <label htmlFor="repeat-password">
        {hindi ? "पासवर्ड फिर भरें" : "Confirm password"}
      </label>
      <input
        id="repeat-password"
        name="confirm"
        autoComplete="new-password"
        type="password"
        required
        minLength={12}
        maxLength={128}
      />
      {state?.ok === false && (
        <p role="alert">
          {hindi
            ? "पासवर्ड जाँचें या नया रीसेट लिंक मँगाएँ।"
            : "Check both passwords or request a new reset link."}
        </p>
      )}
      <button className="auth-button" disabled={pending} type="submit">
        {hindi ? "पासवर्ड बदलें" : "Change password"}
      </button>
    </form>
  );
}
