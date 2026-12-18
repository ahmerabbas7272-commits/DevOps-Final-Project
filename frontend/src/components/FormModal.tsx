import { useId, useState, type FormEvent, type ReactNode } from 'react';
import { ApiError, errorMessage } from '../services/api';
import { Modal } from './Modal';
import { Field, type FieldDef, type FormValues, validateFields } from './Field';
import { Button } from './ui';

/**
 * A dialog generated from a list of fields. It validates before sending, shows the
 * server's messages beside the matching fields, and closes itself when saving succeeds.
 */
export const FormModal = ({
  title,
  description,
  fields,
  initial,
  submitLabel,
  onSubmit,
  onClose,
  children,
}: {
  title: string;
  description?: ReactNode;
  fields: FieldDef[] | ((values: FormValues) => FieldDef[]);
  initial: FormValues;
  submitLabel: string;
  onSubmit: (values: FormValues) => Promise<unknown>;
  onClose: () => void;
  children?: ReactNode;
}) => {
  const formId = useId();
  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [failure, setFailure] = useState<string>();
  const [saving, setSaving] = useState(false);
  const list = typeof fields === 'function' ? fields(values) : fields;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const problems = validateFields(list, values);
    setErrors(problems);
    setFailure(undefined);
    if (Object.keys(problems).length) {
      document.getElementById(`${formId}-${Object.keys(problems)[0]}`)?.focus();
      return;
    }
    setSaving(true);
    try {
      await onSubmit(values);
      onClose();
    } catch (error) {
      if (error instanceof ApiError) setErrors(error.fields);
      setFailure(errorMessage(error));
      setSaving(false);
    }
  };

  return (
    <Modal
      title={title}
      description={description}
      size={list.length > 3 ? 'md' : 'sm'}
      onClose={() => !saving && onClose()}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" form={formId} loading={saving}>
            {submitLabel}
          </Button>
        </>
      }
    >
      <form id={formId} onSubmit={submit} noValidate>
        {failure && (
          <p role="alert" className="bg-bad-bg text-bad mb-5 rounded-lg px-3 py-2">
            {failure}
          </p>
        )}
        {children}
        <div className="grid gap-x-5 gap-y-4 sm:grid-cols-2">
          {list.map((field) => (
            <div key={field.name} className={field.half ? '' : 'sm:col-span-2'}>
              <Field
                id={`${formId}-${field.name}`}
                def={field}
                value={values[field.name]}
                error={errors[field.name]}
                onChange={(value) => {
                  setValues((old) => ({ ...old, ...field.onPick?.(value), [field.name]: value }));
                  setErrors(({ [field.name]: _cleared, ...rest }) => rest);
                }}
              />
            </div>
          ))}
        </div>
      </form>
    </Modal>
  );
};
