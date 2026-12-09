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
// `cookieSession` is what supabase.auth.getSession() reads from the auth cookies.
const mockSession = ref<any>(null)
let cookieSession: any = null
const mockSupabaseClient = {
  auth: {
    getSession: vi.fn(async () => ({ data: { session: cookieSession }, error: null })),
  },
}

vi.mock('../../src/runtime/composables/useSupabaseComposables', () => ({
  useSupabaseClient: () => mockSupabaseClient,
  useSupabaseSession: () => mockSession,
}))

vi.mock('../../src/runtime/composables/useTeamAuthConfig', () => ({
  useTeamAuthConfig: () => ({ loginPage: { value: '/signin' } }),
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
      ResetPasswordForm: { name: 'ResetPasswordForm', template: '<div data-testid="reset-password-form" />' },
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
    cookieSession = null
    vi.mocked($fetch).mockResolvedValue({ success: true } as any)
    vi.spyOn(console, 'error').mockImplementation(() => {})
  })

  afterEach(() => {
    window.history.replaceState(null, '', '/')
  })

  it('shows the password reset form for a hash-format recovery link without team metadata', async () => {
    const accessToken = fakeJwt({
      sub: 'user-1',
      email: 'chef@example.com',
      iat: Math.floor(Date.now() / 1000),
      user_metadata: { email_verified: true },
    })
    setHash({ access_token: accessToken, refresh_token: 'refresh-1', type: 'recovery' })
    // sync-session sets the auth cookies: getSession() sees the session, but no auth
    // event fires, so the session state stays empty (as in the browser)
    vi.mocked($fetch).mockImplementation(async (url: string) => {
      if (url === '/api/auth/sync-session') {
        cookieSession = { access_token: accessToken, user: { id: 'user-1' } }
      }
      return { success: true }
    })

    const wrapper = mountPage()
    await vi.waitFor(() => {
      expect(wrapper.find('[data-testid="reset-password-form"]').exists(), `page shows: ${wrapper.text()}`).toBe(true)
    })

    expect($fetch).toHaveBeenCalledWith('/api/auth/sync-session', expect.objectContaining({
      method: 'POST',
      body: { accessToken, refreshToken: 'refresh-1' },
    }))
    expect(wrapper.text()).toContain('Reset Your Password')
    expect(wrapper.text()).not.toContain('missing team information')
    expect(window.location.hash).toBe('')
  })

  it('shows an expired-link error for a hash-format recovery link when no session can be established', async () => {
    const accessToken = fakeJwt({ sub: 'user-5', email: 'chef@example.com', user_metadata: {} })
    setHash({ access_token: accessToken, refresh_token: 'refresh-5', type: 'recovery' })

    const wrapper = mountPage()
    await vi.waitFor(() => {
      expect(wrapper.text()).toContain('Invalid or expired password reset link')
    })
    expect(wrapper.text()).not.toContain('missing team information')
    expect(wrapper.find('[data-testid="reset-password-form"]').exists()).toBe(false)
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
  })

  it('shows the password reset form for a PKCE recovery link (?code=)', async () => {
    mockRoute.query = { code: 'pkce-code' }
    mockSession.value = { access_token: 'token', user: { id: 'user-4' } }

    const wrapper = mountPage()
    await flushPromises()
    await vi.waitFor(() => {
      expect(wrapper.find('[data-testid="reset-password-form"]').exists()).toBe(true)
    })
    expect($fetch).not.toHaveBeenCalledWith('/api/auth/sync-session', expect.anything())
  })
})
