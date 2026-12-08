import { expect, test, type Page } from '@playwright/test'

const demo = { email: 'owner@demo.local', password: 'Demo@12345' }
async function signIn(page: Page, password = demo.password) {
  await page.getByLabel('Email address').fill(demo.email)
  await page.getByLabel('Password', { exact: true }).fill(password)
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
}

test('landing, owner sign-in, protection, and sign-out', async ({ page }) => {
  await page.goto('/dashboard/machines')
  await expect(page).toHaveURL(/auth\/login\?next=/)
  await page.goto('/')
  await expect(
    page.getByRole('heading', {
      name: /The AI that unifies smart factory monitoring/,
    }),
  ).toBeVisible()
  await expect(
    page
      .getByRole('region', { name: 'Live product preview' })
      .getByText('Press-4'),
  ).toBeVisible()
  await page.getByRole('link', { name: 'Open dashboard' }).click()
  await signIn(page, 'Incorrect123')
  await expect(page.getByRole('main').getByRole('alert')).toContainText(
    'incorrect',
  )
  await signIn(page)
  await expect(
    page.getByRole('heading', { name: 'Operations overview' }),
  ).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Press-4' })).toBeVisible()
  await page.goto('/auth/signup')
  await expect(page).toHaveURL(/\/dashboard$/)
  await page.getByRole('button', { name: 'Owner account' }).click()
  await page.getByRole('button', { name: 'Sign out' }).click()
  await expect(page).toHaveURL(/auth\/login/)
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible()
})

test('forgot-password code, validation, and reset', async ({ page }) => {
  await page.goto('/auth/login')
  await page.getByRole('link', { name: 'Forgot password?' }).click()
  await expect(
    page.getByRole('heading', { name: 'Forgot password', exact: true }),
  ).toBeVisible()
  await page.getByLabel('Email address').fill(demo.email)
  await page.getByRole('button', { name: 'Send verification code' }).click()
  await expect(page.getByText('Dev mailbox')).toBeVisible()
  const code = (await page
    .getByLabel('Demo verification code')
    .textContent())!.trim()
  const wrong = code === '123456' ? '654321' : '123456'
  for (const [i, digit] of [...wrong].entries())
    await page.getByLabel('Digit ' + (i + 1)).fill(digit)
  await page.getByRole('button', { name: 'Verify code' }).click()
  await expect(page.getByRole('main').getByRole('alert')).toContainText(
    'incorrect',
  )
  await page.getByLabel('Digit 1').evaluate((input, code) => {
    const data = new DataTransfer()
    data.setData('text/plain', code)
    input.dispatchEvent(
      new ClipboardEvent('paste', {
        clipboardData: data,
        bubbles: true,
        cancelable: true,
      }),
    )
  }, code)
  await page.getByRole('button', { name: 'Verify code' }).click()
  await page.getByLabel('New password', { exact: true }).fill('abc123')
  await page.getByLabel('Confirm password', { exact: true }).fill('Mismatch1')
  await page.getByRole('button', { name: 'Reset password' }).click()
  await expect(
    page.getByText('Use 8–128 characters with a letter and a number.'),
  ).toBeVisible()
  await page.getByLabel('New password', { exact: true }).fill('UpdatedDemo123')
  await page.getByRole('button', { name: 'Reset password' }).click()
  await expect(page.getByText('Passwords do not match.')).toBeVisible()
  await page
    .getByLabel('Confirm password', { exact: true })
    .fill('UpdatedDemo123')
  await page.getByRole('button', { name: 'Reset password' }).click()
  await expect(
    page.getByRole('heading', { name: 'Sign in', exact: true }),
  ).toBeVisible()
  await signIn(page, 'UpdatedDemo123')
  await expect(
    page.getByRole('heading', { name: 'Operations overview' }),
  ).toBeVisible()
})

test('fault turns into a toast, correlated incident, anomaly marker, and predicted failure', async ({
  page,
}) => {
  await page.goto('/auth/login')
  await signIn(page)
  await page
    .getByRole('navigation', { name: 'Dashboard navigation' })
    .getByRole('link', { name: 'System Health' })
    .click()
  await page.getByLabel('Target machine').selectOption('press-04')
  await page.getByLabel('Fault scenario').selectOption('cooling_failure')
  await page.getByRole('button', { name: 'Inject fault' }).click()
  await expect(page.locator('.toast-stack')).toContainText(
    'Cooling failure · press-04',
  )
  await page
    .getByRole('link', { name: 'View cooling failure incident' })
    .click()
  await expect(
    page.getByRole('heading', { name: 'Correlation timeline' }),
  ).toBeVisible()
  await expect(
    page.getByText('Cooling controller reported low flow and missed response.'),
  ).toBeVisible()
  await page.goto('/dashboard/machines/press-04')
  await expect(page.getByRole('heading', { name: 'Press-4' })).toBeVisible()
  await expect(
    page.getByRole('img', { name: /Temperature history.*1 anomaly/ }),
  ).toBeVisible()
  await expect(
    page.getByText(/Estimated time to failure/).locator('..'),
  ).not.toContainText('No failure forecast')
})

test('offline authentication displays a usable error', async ({
  page,
  context,
}) => {
  await page.goto('/auth/login')
  await expect(page.getByLabel('Email address')).toBeVisible()
  await context.setOffline(true)
  await signIn(page)
  await expect(page.getByRole('main').getByRole('alert')).toContainText(
    'offline',
  )
})

test('work orders persist and alert rules can be created, edited, and deleted', async ({
  page,
}) => {
  await page.goto('/auth/login')
  await signIn(page)
  const nav = page.getByRole('navigation', { name: 'Dashboard navigation' })
  await nav.getByRole('link', { name: 'Maintenance' }).click()
  await page.getByRole('button', { name: 'Create work order' }).click()
  const orderDialog = page.getByRole('dialog', { name: 'Create work order' })
  await orderDialog
    .getByLabel('Work order title')
    .fill('Inspect drive coupling')
  await orderDialog.getByLabel('Notes').fill('Check after the next shift.')
  await orderDialog.getByRole('button', { name: 'Create work order' }).click()
  const order = page.getByRole('row', { name: /Inspect drive coupling/ })
  await order.getByRole('button', { name: 'Complete' }).click()
  await expect(order.getByText('Completed', { exact: true })).toBeVisible()
  await page.reload()
  await expect(order.getByText('Completed', { exact: true })).toBeVisible()

  await nav.getByRole('link', { name: 'Alerts & Notifications' }).click()
  await page.getByRole('button', { name: 'New alert rule' }).click()
  const createRule = page.getByRole('dialog', { name: 'New alert rule' })
  await createRule.getByLabel('Rule name').fill('Drive temperature limit')
  await createRule.getByRole('button', { name: 'Save rule' }).click()
  const ruleRow = page.getByRole('row', { name: /Drive temperature limit/ })
  await ruleRow.getByRole('button', { name: 'Edit' }).click()
  const editRule = page.getByRole('dialog', { name: 'Edit alert rule' })
  await editRule.getByLabel(/^Threshold/).fill('90')
  await editRule.getByRole('button', { name: 'Save rule' }).click()
  await expect(ruleRow.getByText(/90/)).toBeVisible()
  await ruleRow.getByRole('button', { name: 'Delete' }).click()
  await page
    .getByRole('dialog', { name: 'Delete alert rule' })
    .getByRole('button', { name: 'Delete rule' })
    .click()
  await expect(ruleRow).toHaveCount(0)
})

test('switches views without a route request and keeps browser history and deep links', async ({ page }) => {
  await page.goto('/auth/login')
  const routeRequests: string[] = []
  page.on('request', (request) => {
    const url = new URL(request.url())
    const appRoute = url.pathname.startsWith('/dashboard') || url.pathname.startsWith('/auth/')
    if (appRoute && (url.searchParams.has('_rsc') || request.resourceType() === 'document')) {
      routeRequests.push(url.pathname)
    }
  })

  await page.getByRole('link', { name: 'Forgot password?' }).click()
  await expect(page.getByRole('heading', { name: 'Forgot password', exact: true })).toBeVisible()
  await page.getByRole('link', { name: 'Back to sign in' }).click()
  await expect(page.getByRole('heading', { name: 'Sign in', exact: true })).toBeVisible()
  expect(routeRequests).toEqual([])

  await signIn(page)
  await expect(page.getByRole('heading', { name: 'Operations overview' })).toBeVisible()
  routeRequests.length = 0
  const menu = page.getByRole('navigation', { name: 'Dashboard navigation' })
  await menu.getByRole('link', { name: 'Machines', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Machines', exact: true })).toBeVisible()
  await page.locator('a.machine-card[href$="press-04"]').click()
  await expect(page.getByRole('heading', { name: 'Press-4' })).toBeVisible()
  await expect(page).toHaveURL(/\/dashboard\/machines\/press-04$/)
  await page.goBack()
  await expect(page.getByRole('heading', { name: 'Machines', exact: true })).toBeVisible()
  await page.goForward()
  await expect(page.getByRole('heading', { name: 'Press-4' })).toBeVisible()
  expect(routeRequests).toEqual([])

  await page.reload()
  await expect(page.getByRole('heading', { name: 'Press-4' })).toBeVisible()
})

test('all sensor readings are available with selectable history and thresholds', async ({
  page,
}) => {
  await page.goto('/auth/login')
  await signIn(page)
  await page.locator('a.machine-card[href$="press-04"]').click()
  const sensors = page.getByRole('group', { name: 'Select a sensor chart' })
  await expect(sensors.getByRole('button')).toHaveCount(7)
  const shadedArea = page.locator('.sensor-history .recharts-reference-area-rect')
  const limitLine = page.locator('.sensor-history .recharts-reference-line-line')
  const limitY = async () => Number(await limitLine.getAttribute('y1'))
  const shadedY = () => shadedArea.evaluate((area: SVGGraphicsElement) => area.getBBox().y)
  expect(await shadedY()).toBeLessThan(await limitY())
  const proximity = sensors.getByRole('button', { name: /^Proximity/ })
  await expect(proximity).toContainText(/\d+\.\d+ mm/)
  await expect(proximity).toContainText('Min 8.0 mm')
  await proximity.click()
  await page.getByRole('button', { name: '7d', exact: false }).click()
  await expect(
    page.getByRole('img', { name: /Proximity history in mm/ }),
  ).toBeVisible()
  expect(await shadedY()).toBeCloseTo(await limitY(), 2)

  const nav = page.getByRole('navigation', { name: 'Dashboard navigation' })
  await nav.getByRole('link', { name: 'Settings', exact: true }).click()
  await expect(page.getByLabel('Pressure (kPa)', { exact: true })).toHaveValue(
    '520',
  )
  await nav.getByRole('link', { name: 'Alerts & Notifications' }).click()
  await page.getByRole('button', { name: 'New alert rule' }).click()
  const dialog = page.getByRole('dialog', { name: 'New alert rule' })
  await dialog
    .getByLabel('Metric', { exact: true })
    .selectOption('proximity_mm')
  await expect(
    dialog.getByText('Triggers at or below this distance.'),
  ).toBeVisible()
})
