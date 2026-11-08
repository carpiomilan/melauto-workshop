// Result of a form Server Function used with useActionState.
// On failure the submitted values come back so the form can show what the user typed
// (React resets uncontrolled forms after an action). `n` changes every submit so the
// form remounts with those values.
export type FormState = {
  n: number;
  error?: string;
  conflict?: boolean; // someone else saved this record since it was opened
  ok?: string; // success message to show
  matches?: { href: string; label: string }[]; // possible duplicates to show with the error
  values?: Record<string, string>;
};

export const initialFormState: FormState = { n: 0 };

export function failed(prev: FormState, formData: FormData, error: string, conflict = false): FormState {
  const values: Record<string, string> = {};
  formData.forEach((v, k) => {
    if (typeof v === "string" && !k.startsWith("$ACTION")) values[k] = v;
  });
  return { n: prev.n + 1, error, conflict, values };
}

export const CONFLICT_MESSAGE =
  "Someone else saved this since you opened it. Your changes are still below. Reload to see theirs, or save yours over the top.";
