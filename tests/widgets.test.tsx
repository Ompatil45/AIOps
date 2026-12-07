import { useState } from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import { expect, it } from 'vitest'
import { CodeInput } from '@/components/auth/code-input'
import { ErrorState } from '@/components/ui/primitives'
import { ApiError } from '@/lib/errors'

function CodeHarness() {
  const [value, setValue] = useState('')
  return <CodeInput value={value} onChange={setValue}/>
}
it('advances focus and accepts a full paste across all six cells', () => {
  render(<CodeHarness/>)
  const cells = screen.getAllByRole('textbox')
  fireEvent.change(cells[0], { target: { value: '1' } })
  expect(cells[1]).toHaveFocus()
  fireEvent.paste(cells[1], { clipboardData: { getData: () => '924-675' } })
  expect(cells.map((cell) => (cell as HTMLInputElement).value).join('')).toBe('924675')
  expect(cells[5]).toHaveFocus()
})
it('announces offline errors through an accessible alert', () => {
  render(<ErrorState error={new ApiError('OFFLINE')}/>)
  expect(screen.getByRole('alert')).toHaveTextContent('offline')
})

