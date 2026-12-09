<template>
  <div class="space-y-6">
    <!-- Alert for messages -->
    <UAlert
      v-if="message"
      :color="messageType"
      :title="messageType === 'error' ? 'Error' : 'Success'"
      :description="message"
      :icon="messageType === 'error' ? 'i-heroicons-exclamation-triangle' : 'i-heroicons-check-circle'"
    />

    <!-- Password Reset Form -->
    <UForm
      :schema="passwordSchema"
      :state="form"
      class="space-y-4"
      @submit="handlePasswordReset"
    >
      <!-- New Password Field -->
      <UFormField
        label="New Password"
        name="password"
        required
        :description="passwordHelpText"
      >
        <UInput
          v-model="form.password"
          :type="showPassword ? 'text' : 'password'"
          placeholder="Enter your new password"
          autocomplete="new-password"
          :disabled="isLoading"
          icon="i-heroicons-lock-closed"
          size="lg"
        >
          <template #trailing>
            <UButton
              type="button"
              variant="ghost"
              size="sm"
              color="neutral"
              :icon="showPassword ? 'i-heroicons-eye-slash' : 'i-heroicons-eye'"
              :aria-label="showPassword ? 'Hide password' : 'Show password'"
              @click="showPassword = !showPassword"
            />
          </template>
        </UInput>
      </UFormField>

      <!-- Confirm Password Field -->
      <UFormField
        label="Confirm New Password"
        name="confirmPassword"
        required
      >
        <UInput
          v-model="form.confirmPassword"
          :type="showConfirmPassword ? 'text' : 'password'"
          placeholder="Confirm your new password"
          autocomplete="new-password"
          :disabled="isLoading"
          icon="i-heroicons-lock-closed"
          size="lg"
        >
          <template #trailing>
            <UButton
              type="button"
              variant="ghost"
              size="sm"
              color="neutral"
              :icon="showConfirmPassword ? 'i-heroicons-eye-slash' : 'i-heroicons-eye'"
              :aria-label="showConfirmPassword ? 'Hide password' : 'Show password'"
              @click="showConfirmPassword = !showConfirmPassword"
            />
          </template>
        </UInput>
      </UFormField>

      <!-- Submit Button -->
      <UButton
        type="submit"
        :loading="isLoading"
        color="primary"
        size="lg"
        block
        class="mt-6"
      >
        Reset Password
      </UButton>
    </UForm>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, computed } from 'vue'
import * as v from 'valibot'
import type { FormSubmitEvent } from '@nuxt/ui'
import { $fetch } from 'ofetch'
import { useSupabaseClient } from '../composables/useSupabaseComposables'
import { usePasswordPolicy } from '../composables/usePasswordPolicy'
import { useRuntimeConfig } from '#imports'

interface ResetPasswordForm {
  password: string
  confirmPassword: string
}

const props = defineProps<{
  // Recovery session held in memory by the confirm page. When given, the password is updated
  // with this token, the recovery session is ended and the user signs in fresh with the new password.
  sessionTokens?: { access_token: string, refresh_token: string }
}>()

const emit = defineEmits<{
  success: [result?: { signedIn: boolean }]
  error: [error: string]
}>()

// Get Supabase client and config
const supabase = useSupabaseClient()
const runtimeConfig = useRuntimeConfig()

// Form state
const form = reactive<ResetPasswordForm>({
  password: '',
  confirmPassword: '',
})

// Get password policy composable
const { getPasswordSchema, createConfirmPasswordValidator, passwordHelpText } = usePasswordPolicy()

// Dynamic validation schema using password policy
const passwordSchema = computed(() => v.object({
  password: getPasswordSchema(),
  confirmPassword: createConfirmPasswordValidator(() => form.password),
}))

// UI state
const isLoading = ref(false)
const showPassword = ref(false)
const showConfirmPassword = ref(false)
const message = ref('')
const messageType = ref<'error' | 'success'>('error')

// Handle password reset
const handlePasswordReset = async (event: FormSubmitEvent<any>) => {
  try {
    isLoading.value = true
    message.value = ''

    const supabaseUrl = runtimeConfig.public.supabase?.url
    const supabaseKey = runtimeConfig.public.supabase?.key
    if (!supabaseUrl || !supabaseKey) {
      throw new Error('Supabase configuration not available')
    }

    let accessToken = props.sessionTokens?.access_token
    if (!accessToken) {
      const { data: { session: currentSession } } = await supabase.auth.getSession()
      accessToken = currentSession?.access_token
    }
    if (!accessToken) {
      throw new Error('No valid session found for password update')
    }

    const authHeaders = {
      'Authorization': `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
      'apikey': supabaseKey,
    }

    // Update user's password using direct API approach (same as PasswordSetupForm)
    let updatedUser: { email?: string } | undefined
    try {
      updatedUser = await $fetch<{ email?: string }>(`${supabaseUrl}/auth/v1/user`, {
        method: 'PUT',
        headers: authHeaders,
        body: {
          password: event.data.password,
        },
      })
    }
    catch (apiError: unknown) {
      const err = apiError as Error & { data?: { error_code?: string } }
      if (err.data?.error_code === 'same_password') {
        message.value = 'Choose a password you haven\'t used before.'
        messageType.value = 'error'
        return
      }
      throw new Error(`Failed to reset password: ${err.message || 'Unknown error'}`)
    }

    let signedIn = true
    if (props.sessionTokens) {
      // End the recovery session and start a normal one with the new password
      await $fetch(`${supabaseUrl}/auth/v1/logout?scope=local`, { method: 'POST', headers: authHeaders })
        .catch(() => {})
      const { error: signInError } = updatedUser?.email
        ? await supabase.auth.signInWithPassword({ email: updatedUser.email, password: event.data.password })
        : { error: new Error('Missing email') }
      signedIn = !signInError
    }

    // Success!
    message.value = 'Password reset successfully!'
    messageType.value = 'success'

    // Emit success after a short delay
    setTimeout(() => {
      emit('success', { signedIn })
    }, 1000)
  }
  catch (error: any) {
    console.error('Password reset error:', error)
    message.value = error.message || 'Failed to reset password'
    messageType.value = 'error'
    emit('error', error.message || 'Failed to reset password')
  }
  finally {
    isLoading.value = false
  }
}
</script>
