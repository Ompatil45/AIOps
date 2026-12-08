'use client'

import { useMutation } from '@tanstack/react-query'
import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { PasswordRules } from './password-rules'
import { ErrorState } from '@/components/ui/primitives'
import { ApiError, errorMessage } from '@/lib/errors'
import { changePasswordSchema } from '@/lib/schemas'
import { services } from '@/lib/services'
import { useUi } from '@/store/ui'
import type { ChangePasswordInput } from '@/types'

export function ChangePassword({ close }: { close?: () => void }) {
  const {
    register,
    handleSubmit,
    watch,
    reset,
    setError,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: { current: '', password: '', confirm: '' },
  })
  const notify = useUi((s) => s.notify)
  const mutation = useMutation({
    mutationFn: (values: ChangePasswordInput) =>
      services.auth.changePassword(values),
    onSuccess: () => {
      reset()
      notify('Password updated')
      close?.()
    },
    onError: (error) => {
      if (error instanceof ApiError && error.fields?.current)
        setError(
          'current',
          { message: error.fields.current },
          { shouldFocus: true },
        )
      notify(errorMessage(error), 'critical')
    },
  })
  return (
    <form
      className="form-stack"
      onSubmit={handleSubmit((values) =>
        mutation.mutateAsync(values).catch(() => undefined),
      )}
    >
      {mutation.isError && <ErrorState error={mutation.error} />}
      {(['current', 'password', 'confirm'] as const).map((key) => (
        <div key={key} className="field">
          <label htmlFor={'change-' + key}>
            {
              {
                current: 'Current password',
                password: 'New password',
                confirm: 'Confirm new password',
              }[key]
            }
          </label>
          <input
            id={'change-' + key}
            type="password"
            autoComplete={
              key === 'current' ? 'current-password' : 'new-password'
            }
            aria-invalid={!!errors[key]}
            aria-describedby={
              errors[key] ? 'change-' + key + '-error' : undefined
            }
            {...register(key)}
          />
          {errors[key] && (
            <small className="field-error" id={'change-' + key + '-error'}>
              {errors[key]?.message}
            </small>
          )}
          {key === 'password' && <PasswordRules value={watch('password')} />}
        </div>
      ))}
      <button
        className="button primary"
        type="submit"
        disabled={mutation.isPending}
      >
        {mutation.isPending ? 'Saving…' : 'Change password'}
      </button>
    </form>
  )
}
