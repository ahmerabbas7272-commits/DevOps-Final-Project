import { useState, type FormEvent } from 'react';
import { ApiError, errorMessage } from '../services/api';
import { Field, validateFields, type FieldDef, type FormValues } from './Field';
import { Button } from './ui';

/** The single-column form used on the signed-out pages. */
export const AuthForm = ({ fields, submitLabel, onSubmit }: { fields: FieldDef[]; submitLabel: string; onSubmit: (values: FormValues) => Promise<unknown> }) => {
  const [values, setValues] = useState<FormValues>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [failure, setFailure] = useState<string>();
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const problems = validateFields(fields, values);
    setErrors(problems);
    setFailure(undefined);
    if (Object.keys(problems).length) return;
    setBusy(true);
    try {
      await onSubmit(values);
    } catch (error) {
      if (error instanceof ApiError) setErrors(error.fields);
      setFailure(errorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} noValidate className="space-y-5">
      {failure && (
        <p role="alert" className="bg-bad-bg text-bad rounded-lg px-3 py-2.5">
          {failure}
        </p>
      )}
      {fields.map((f) => (
        <Field key={f.name} id={f.name} def={f} value={values[f.name]} error={errors[f.name]} onChange={(v) => setValues((old) => ({ ...old, [f.name]: v }))} />
      ))}
      <Button type="submit" loading={busy} className="w-full">
        {submitLabel}
      </Button>
    </form>
  );
};
