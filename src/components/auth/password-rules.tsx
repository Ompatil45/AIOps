import { CircleCheck } from 'lucide-react'
import { passwordRules } from '@/lib/schemas'

export function PasswordRules({ value }: { value: string }) {
  const score = passwordRules.filter((rule) => rule.test(value)).length
  return (
    <div className="password-rules">
      <div
        className="strength-meter"
        aria-label={score + ' of 3 password rules met'}
        role="meter"
        aria-valuemin={0}
        aria-valuemax={3}
        aria-valuenow={score}
      >
        {passwordRules.map((rule, i) => (
          <span key={rule.label} className={i < score ? 'filled' : ''} />
        ))}
      </div>
      <ul>
        {passwordRules.map((rule) => (
          <li key={rule.label} className={rule.test(value) ? 'met' : ''}>
            <CircleCheck size={13} aria-hidden="true" />
            <span>{rule.label}</span>
            <span className="sr-only">
              {rule.test(value) ? ' met' : ' required'}
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}
