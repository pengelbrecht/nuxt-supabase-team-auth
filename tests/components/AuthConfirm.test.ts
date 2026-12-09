import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { ref } from 'vue'
import { $fetch } from 'ofetch'
import AuthConfirm from '../../src/runtime/pages/auth/confirm.vue'

// Route / router
const mockRoute = { query: {} as Record<string, string>, params: {} }
const mockRouter = { push: vi.fn() }

vi.mock('#imports', () => ({
  useRoute: () => mockRoute,
  useRouter: () => mockRouter,
  definePageMeta: vi.fn(),
  defineOptions: vi.fn(),
}))

// Supabase client + session state.
// `mockSession` is @nuxtjs/supabase's session state, which only auth events fill.
// `storedSession` is what supabase.auth.getSession() reads from the auth cookies.
const mockSession = ref<any>(null)
let storedSession: any = null
const mockSupabaseClient = {
  auth: {
    getSession: vi.fn(async () => ({ data: { session: storedSession }, error: null })),
    signOut: vi.fn(),
    // auth-js internal: clears this browser's stored session without calling /logout
    _removeSession: vi.fn(async () => {
      storedSession = null
      mockSession.value = null
    }),
  },
}

vi.mock('../../src/runtime/composables/useSupabaseComposables', () => ({
  useSupabaseClient: () => mockSupabaseClient,
  useSupabaseSession: () => mockSession,
}))

vi.mock('../../src/runtime/composables/useTeamAuthConfig', () => ({
  useTeamAuthConfig: () => ({ loginPage: { value: '/signin' }, redirectTo: { value: '/dashboard' } }),
}))

vi.mock('ofetch', () => ({
  $fetch: vi.fn(),
}))

const passthrough = (name: string) => ({ name, template: '<div><slot name="header" /><slot /></div>' })

const mountPage = () => mount(AuthConfirm, {
  global: {
    stubs: {
      UCard: passthrough('UCard'),
      UIcon: true,
      UButton: passthrough('UButton'),
      UFormField: passthrough('UFormField'),
      UInput: true,
      PasswordSetupForm: { name: 'PasswordSetupForm', template: '<div data-testid="password-setup-form" />' },
      ResetPasswordForm: {
        name: 'ResetPasswordForm',
        props: ['sessionTokens'],
        emits: ['success', 'error'],
        template: '<div data-testid="reset-password-form" />',
      },
    },
  },
})

// Unsigned JWT with the given claims. The page only base64-decodes the payload.
const fakeJwt = (claims: Record<string, unknown>) => {
  const encode = (obj: unknown) => btoa(JSON.stringify(obj)).replace(/=+$/, '')
  return `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode(claims)}.signature`
}

const setHash = (params: Record<string, string>) => {
  window.history.replaceState(null, '', `/auth/confirm#${new URLSearchParams(params).toString()}`)
}

describe('auth/confirm page', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockRoute.query = {}
    mockSession.value = null
    storedSession = null
    vi.mocked($fetch).mockResolvedValue({ success: true } as any)
    vi.spyOn(console, 'error').mockImplementation(() => {})
  })

  afterEach(() => {
    window.history.replaceState(null, '', '/')
  })

  it('shows the reset form for a hash-format recovery link and keeps the tokens in memory only', async () => {
    const accessToken = fakeJwt({
      sub: 'user-1',
      email: 'chef@example.com',
      iat: Math.floor(Date.now() / 1000),
      user_metadata: { email_verified: true },
    })
    setHash({ access_token: accessToken, refresh_token: 'refresh-1', type: 'recovery' })

    const wrapper = mountPage()
    await vi.waitFor(() => {
      expect(wrapper.find('[data-testid="reset-password-form"]').exists(), `page shows: ${wrapper.text()}`).toBe(true)
    })

    expect(wrapper.text()).toContain('Reset Your Password')
    // heading uses Nuxt UI's semantic colour so it follows dark mode in consumer apps
    expect(wrapper.find('h1').classes()).toContain('text-highlighted')
    expect(wrapper.text()).not.toContain('missing team information')
    // no cookie is written: sync-session is not called for recovery links
    expect($fetch).not.toHaveBeenCalledWith('/api/auth/sync-session', expect.anything())
    expect(wrapper.findComponent({ name: 'ResetPasswordForm' }).props('sessionTokens')).toEqual({
      access_token: accessToken,
      refresh_token: 'refresh-1',
    })
    expect(window.location.hash).toBe('')
  })

  it('tells the user to sign in when the fresh sign-in after the reset failed', async () => {
    const accessToken = fakeJwt({ sub: 'user-5', email: 'chef@example.com', user_metadata: {} })
    setHash({ access_token: accessToken, refresh_token: 'refresh-5', type: 'recovery' })

    const wrapper = mountPage()
    await vi.waitFor(() => {
      expect(wrapper.find('[data-testid="reset-password-form"]').exists()).toBe(true)
    })
    wrapper.findComponent({ name: 'ResetPasswordForm' }).vm.$emit('success', { signedIn: false })
    await flushPromises()

    expect(wrapper.text()).toContain('Please sign in with your new password.')
    expect(wrapper.text()).toContain('Go to Sign In')
    expect(wrapper.text()).not.toContain('Go to Dashboard')
  })

  it('still rejects a hash-format invite link without team metadata', async () => {
    const accessToken = fakeJwt({
      sub: 'user-2',
      email: 'invitee@example.com',
      iat: Math.floor(Date.now() / 1000),
      user_metadata: {},
    })
    setHash({ access_token: accessToken, refresh_token: 'refresh-2', type: 'invite' })

    const wrapper = mountPage()
    await vi.waitFor(() => {
      expect(wrapper.text()).toContain('Invalid invitation: missing team information')
    })
    expect(wrapper.find('[data-testid="reset-password-form"]').exists()).toBe(false)
  })

  it('shows password setup for a hash-format invite link with team metadata', async () => {
    const accessToken = fakeJwt({
      sub: 'user-3',
      email: 'newchef@example.com',
      iat: Math.floor(Date.now() / 1000),
      user_metadata: { team_id: 'team-1', team_name: 'Kitchen', role: 'member' },
    })
    setHash({ access_token: accessToken, refresh_token: 'refresh-3', type: 'invite' })

    const wrapper = mountPage()
    await vi.waitFor(() => {
      expect(wrapper.find('[data-testid="password-setup-form"]').exists()).toBe(true)
    })
    expect(wrapper.text()).toContain('Set Up Your Account')
    expect($fetch).toHaveBeenCalledWith('/api/auth/sync-session', expect.objectContaining({
      method: 'POST',
      body: { accessToken, refreshToken: 'refresh-3' },
    }))
  })

  it('shows the reset form for a PKCE recovery link and drops the stored session before showing it', async () => {
    window.history.replaceState(null, '', '/auth/confirm?code=pkce-code')
    mockRoute.query = { code: 'pkce-code' }
    // @nuxtjs/supabase exchanged the code and stored the session before the page runs
    storedSession = { access_token: 'pkce-access', refresh_token: 'pkce-refresh', user: { id: 'user-4' } }
    mockSession.value = storedSession

    const wrapper = mountPage()
    await flushPromises()
    await vi.waitFor(() => {
      expect(wrapper.find('[data-testid="reset-password-form"]').exists(), `page shows: ${wrapper.text()}`).toBe(true)
    })

    expect(wrapper.findComponent({ name: 'ResetPasswordForm' }).props('sessionTokens')).toEqual({
      access_token: 'pkce-access',
      refresh_token: 'pkce-refresh',
    })
    // local copy removed without revoking the session on the server
    expect(mockSupabaseClient.auth._removeSession).toHaveBeenCalled()
    expect(mockSupabaseClient.auth.signOut).not.toHaveBeenCalled()
    expect(storedSession).toBeNull()
    expect(window.location.search).toBe('')
    expect($fetch).not.toHaveBeenCalledWith('/api/auth/sync-session', expect.anything())
  })
})
