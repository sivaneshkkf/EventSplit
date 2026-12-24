import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { toast } from 'sonner'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ForgotPasswordForm } from '@/features/authentication/ForgotPasswordForm'
import { LoginForm } from '@/features/authentication/LoginForm'
import { RegisterForm } from '@/features/authentication/RegisterForm'
import { sendPasswordResetEmail, signIn, signUp } from '@/services/auth.service'
import { LocationProbe, makeAuth, renderRoutes } from '../test-utils'

vi.mock('@/services/auth.service', () => ({
  signIn: vi.fn(),
  signUp: vi.fn(),
  sendPasswordResetEmail: vi.fn(),
  resendVerificationEmail: vi.fn(),
}))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

const signedOut = makeAuth({ status: 'unauthenticated' })

function renderForm(element, { path = '/form', initialEntries = ['/form'], auth = signedOut } = {}) {
  return renderRoutes(
    [
      {
        path,
        element: (
          <>
            {element}
            <LocationProbe />
          </>
        ),
      },
      { path: '/verify-email', element: <LocationProbe /> },
    ],
    { initialEntries, auth },
  )
}

beforeEach(() => {
  vi.mocked(signIn).mockReset()
  vi.mocked(signUp).mockReset()
  vi.mocked(sendPasswordResetEmail).mockReset()
})

describe('LoginForm', () => {
  it('shows validation errors next to the fields and does not call Supabase', async () => {
    renderForm(<LoginForm />)
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }))
    expect(await screen.findByText('Enter your email address.')).toBeInTheDocument()
    expect(screen.getByText('Enter your password.')).toBeInTheDocument()
    expect(signIn).not.toHaveBeenCalled()
  })

  it('signs in with trimmed credentials', async () => {
    vi.mocked(signIn).mockResolvedValue({ session: {} })
    renderForm(<LoginForm />)
    await userEvent.type(screen.getByLabelText('Email'), '  me@example.com ')
    await userEvent.type(screen.getByLabelText('Password'), 'secret123')
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }))
    await waitFor(() => expect(signIn).toHaveBeenCalledWith({ email: 'me@example.com', password: 'secret123' }))
  })

  it('shows a friendly error for wrong credentials', async () => {
    vi.mocked(signIn).mockRejectedValue({ code: 'invalid_credentials', message: 'Invalid login credentials' })
    renderForm(<LoginForm />)
    await userEvent.type(screen.getByLabelText('Email'), 'me@example.com')
    await userEvent.type(screen.getByLabelText('Password'), 'wrongpass1')
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Incorrect email or password.')
  })

  it('offers to resend the verification email for unconfirmed accounts', async () => {
    vi.mocked(signIn).mockRejectedValue({ code: 'email_not_confirmed', message: 'Email not confirmed' })
    renderForm(<LoginForm />)
    await userEvent.type(screen.getByLabelText('Email'), 'me@example.com')
    await userEvent.type(screen.getByLabelText('Password'), 'secret123')
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }))
    expect(await screen.findByRole('button', { name: /resend verification email/i })).toBeEnabled()
  })

  it('disables the form while Supabase is not configured', () => {
    renderForm(<LoginForm />, { auth: makeAuth({ status: 'unconfigured' }) })
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeDisabled()
    expect(screen.getByLabelText('Email')).toBeDisabled()
  })
})

describe('RegisterForm', () => {
  async function fillValid() {
    await userEvent.type(screen.getByLabelText(/full name/i), 'Siva Kumar')
    await userEvent.type(screen.getByLabelText(/^email/i), 'siva@example.com')
    await userEvent.type(screen.getByLabelText(/^password/i), 'tripfund1')
    await userEvent.type(screen.getByLabelText(/confirm password/i), 'tripfund1')
  }

  it('rejects mismatched passwords', async () => {
    renderForm(<RegisterForm />)
    await userEvent.type(screen.getByLabelText(/full name/i), 'Siva')
    await userEvent.type(screen.getByLabelText(/^email/i), 'siva@example.com')
    await userEvent.type(screen.getByLabelText(/^password/i), 'tripfund1')
    await userEvent.type(screen.getByLabelText(/confirm password/i), 'tripfund2')
    await userEvent.click(screen.getByRole('button', { name: 'Create account' }))
    expect(await screen.findByText('Passwords do not match.')).toBeInTheDocument()
    expect(signUp).not.toHaveBeenCalled()
  })

  it('sends the user to "check your email" when confirmation is required', async () => {
    vi.mocked(signUp).mockResolvedValue({ user: { id: 'u1' }, session: null })
    renderForm(<RegisterForm />, { initialEntries: ['/form?redirect=%2Finvite%2Fabc'] })
    await fillValid()
    await userEvent.click(screen.getByRole('button', { name: 'Create account' }))
    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent('/verify-email'))
    expect(signUp).toHaveBeenCalledWith({
      fullName: 'Siva Kumar',
      email: 'siva@example.com',
      password: 'tripfund1',
      redirectPath: '/invite/abc',
    })
  })

  it('goes straight on, with no email step, when confirmation is off', async () => {
    vi.mocked(signUp).mockResolvedValue({ user: { id: 'u1' }, session: { access_token: 't' } })
    renderForm(<RegisterForm />)
    await fillValid()
    await userEvent.click(screen.getByRole('button', { name: 'Create account' }))
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Account created. Welcome to EventSplit!'))
    expect(screen.getByTestId('location')).toHaveTextContent('/form') // GuestOnly forwards the signed-in user
  })

  it('shows the server error when sign-up fails', async () => {
    vi.mocked(signUp).mockRejectedValue({ code: 'weak_password', message: 'Password is too weak' })
    renderForm(<RegisterForm />)
    await fillValid()
    await userEvent.click(screen.getByRole('button', { name: 'Create account' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/too weak/i)
  })
})

describe('ForgotPasswordForm', () => {
  it('confirms without revealing whether the account exists', async () => {
    vi.mocked(sendPasswordResetEmail).mockResolvedValue({})
    renderForm(<ForgotPasswordForm />)
    await userEvent.type(screen.getByLabelText('Email'), 'someone@example.com')
    await userEvent.click(screen.getByRole('button', { name: 'Send reset link' }))
    expect(await screen.findByRole('status')).toHaveTextContent(/if an account exists for someone@example.com/i)
  })
})
