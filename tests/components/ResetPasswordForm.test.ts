import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { $fetch } from 'ofetch'
import ResetPasswordForm from '../../src/runtime/components/ResetPasswordForm.vue'

vi.mock('#imports', () => ({
  useRuntimeConfig: () => ({
    public: {
      supabase: { url: 'http://supabase.test', key: 'anon-key' },
      teamAuth: {},
    },
  }),
}))

const mockSupabaseClient = {
  auth: {
    getSession: vi.fn(),
    signInWithPassword: vi.fn(),
  },
}

vi.mock('../../src/runtime/composables/useSupabaseComposables', () => ({
  useSupabaseClient: () => mockSupabaseClient,
}))

vi.mock('ofetch', () => ({
  $fetch: vi.fn(),
}))

const stubs = {
  UAlert: { props: ['description'], template: '<div class="u-alert">{{ description }}</div>' },
  UForm: {
    props: ['state', 'schema'],
    emits: ['submit'],
    template: '<form @submit.prevent="$emit(\'submit\', { data: { ...state } })"><slot /></form>',
  },
  UFormField: { template: '<div><slot /></div>' },
  UInput: {
    props: ['modelValue'],
    emits: ['update:modelValue'],
    template: '<div><input :value="modelValue" @input="$emit(\'update:modelValue\', $event.target.value)"><slot name="trailing" /></div>',
  },
  UButton: { template: '<button type="button"><slot /></button>' },
  UIcon: true,
}

const recoveryTokens = { access_token: 'recovery-access', refresh_token: 'recovery-refresh' }

const fetchError = (status: number, data: Record<string, unknown>) =>
  Object.assign(new Error(`[PUT] "http://supabase.test/auth/v1/user": ${status} Unprocessable Entity`), {
    statusCode: status,
    data,
  })

const submitNewPassword = async (wrapper: ReturnType<typeof mount>, password = 'NewPassw0rd!') => {
  const inputs = wrapper.findAll('input')
  await inputs[0]!.setValue(password)
  await inputs[1]!.setValue(password)
  await wrapper.find('form').trigger('submit')
  await flushPromises()
}

describe('ResetPasswordForm', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.useRealTimers()
    vi.spyOn(console, 'error').mockImplementation(() => {})
    mockSupabaseClient.auth.signInWithPassword.mockResolvedValue({ data: {}, error: null })
    vi.mocked($fetch).mockImplementation(async (url: string) => {
      if (url.endsWith('/auth/v1/user')) return { id: 'user-1', email: 'chef@example.com' }
      return {}
    })
  })

  it('updates the password with the in-memory recovery token, ends the recovery session and signs in fresh', async () => {
    const wrapper = mount(ResetPasswordForm, { props: { sessionTokens: recoveryTokens }, global: { stubs } })
    await submitNewPassword(wrapper)

    // never reads a stored client session
    expect(mockSupabaseClient.auth.getSession).not.toHaveBeenCalled()
    expect($fetch).toHaveBeenCalledWith('http://supabase.test/auth/v1/user', expect.objectContaining({
      method: 'PUT',
      headers: expect.objectContaining({ Authorization: 'Bearer recovery-access' }),
      body: { password: 'NewPassw0rd!' },
    }))
    expect($fetch).toHaveBeenCalledWith('http://supabase.test/auth/v1/logout?scope=local', expect.objectContaining({
      method: 'POST',
      headers: expect.objectContaining({ Authorization: 'Bearer recovery-access' }),
    }))
    expect(mockSupabaseClient.auth.signInWithPassword).toHaveBeenCalledWith({
      email: 'chef@example.com',
      password: 'NewPassw0rd!',
    })

    await vi.waitFor(() => expect(wrapper.emitted('success')).toBeTruthy(), { timeout: 2000 })
    expect(wrapper.emitted('success')![0]).toEqual([{ signedIn: true }])
  })

  it('reports signedIn: false when the fresh sign-in fails', async () => {
    mockSupabaseClient.auth.signInWithPassword.mockResolvedValue({ data: {}, error: new Error('nope') })
    const wrapper = mount(ResetPasswordForm, { props: { sessionTokens: recoveryTokens }, global: { stubs } })
    await submitNewPassword(wrapper)

    await vi.waitFor(() => expect(wrapper.emitted('success')).toBeTruthy(), { timeout: 2000 })
    expect(wrapper.emitted('success')![0]).toEqual([{ signedIn: false }])
  })

  it('shows a plain message and keeps the form when the new password equals the old one', async () => {
    vi.mocked($fetch).mockRejectedValueOnce(fetchError(422, {
      code: 422,
      error_code: 'same_password',
      msg: 'New password should be different from the old password.',
    }))
    const wrapper = mount(ResetPasswordForm, { props: { sessionTokens: recoveryTokens }, global: { stubs } })
    await submitNewPassword(wrapper)

    expect(wrapper.text()).toContain('Choose a password you haven\'t used before.')
    expect(wrapper.text()).not.toContain('422')
    expect(wrapper.emitted('error')).toBeFalsy()
    expect(wrapper.find('form').exists()).toBe(true)
    expect(mockSupabaseClient.auth.signInWithPassword).not.toHaveBeenCalled()
  })

  it('keeps other update errors as they are', async () => {
    vi.mocked($fetch).mockRejectedValueOnce(fetchError(422, {
      code: 422,
      error_code: 'weak_password',
      msg: 'Password is too weak.',
    }))
    const wrapper = mount(ResetPasswordForm, { props: { sessionTokens: recoveryTokens }, global: { stubs } })
    await submitNewPassword(wrapper)

    expect(wrapper.emitted('error')![0]![0]).toContain('Failed to reset password')
    expect(wrapper.text()).not.toContain('Choose a password you haven\'t used before.')
  })
})
