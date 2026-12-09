<template>
  <div class="min-h-screen bg-gray-50 dark:bg-gray-900 flex items-center justify-center p-4">
    <UCard class="w-full max-w-md">
      <template #header>
        <div class="text-center">
          <h1 class="text-2xl font-bold text-gray-900 dark:text-gray-100">
            {{ getTitle() }}
          </h1>
          <p
            v-if="getSubtitle()"
            class="text-sm text-gray-600 dark:text-gray-400 mt-2"
          >
            {{ getSubtitle() }}
          </p>
        </div>
      </template>

      <div class="space-y-4">
        <!-- Processing State -->
        <div
          v-if="status === 'processing'"
          class="text-center space-y-4"
        >
          <UIcon
            name="i-lucide-loader-2"
            class="animate-spin w-8 h-8 mx-auto text-primary-500"
          />
          <p class="text-gray-600 dark:text-gray-400">
            Processing confirmation...
          </p>
        </div>

        <!-- Password Setup Form (for invitations) -->
        <PasswordSetupForm
          v-else-if="status === 'password-setup' && confirmationType === 'invite'"
          :email="userEmail"
          :team-name="teamName"
          :session-data="sessionTokens"
          @success="handlePasswordSetupSuccess"
          @error="handlePasswordSetupError"
        />

        <!-- Password Reset Form -->
        <ResetPasswordForm
          v-else-if="status === 'password-setup' && confirmationType === 'recovery'"
          :session-tokens="sessionTokens"
          @success="handlePasswordResetSuccess"
          @error="handlePasswordResetError"
        />

        <!-- Success State -->
        <div
          v-else-if="status === 'success'"
          class="text-center space-y-4"
        >
          <UIcon
            name="i-lucide-check-circle"
            class="w-8 h-8 mx-auto text-green-500"
          />
          <div>
            <p class="text-lg font-medium text-gray-900 dark:text-gray-100">
              {{ getSuccessMessage() }}
            </p>
            <p
              v-if="teamName && confirmationType === 'invite'"
              class="text-gray-600 dark:text-gray-400 mt-2"
            >
              Welcome to {{ teamName }}!
            </p>
          </div>
          <p
            v-if="signInRequired"
            class="text-gray-600 dark:text-gray-400"
          >
            Please sign in with your new password.
          </p>
          <UButton
            v-if="signInRequired"
            size="lg"
            class="w-full justify-center"
            @click="goToSignin"
          >
            Go to Sign In
          </UButton>
          <UButton
            v-else
            size="lg"
            class="w-full justify-center"
            @click="goToDashboard"
          >
            Go to Dashboard
          </UButton>
        </div>

        <!-- Expired / already-used link -->
        <div
          v-else-if="status === 'expired'"
          class="space-y-4"
        >
          <div class="text-center">
            <UIcon
              name="i-lucide-clock-alert"
              class="w-8 h-8 mx-auto text-amber-500"
            />
          </div>

          <template v-if="confirmationType === 'invite' && teamId">
            <template v-if="!resendSent">
              <p class="text-gray-600 dark:text-gray-400 text-center">
                This invitation link has expired or has already been used. Enter your email address and we'll send you a new link.
              </p>
              <UFormField
                label="Email"
                :error="resendError || undefined"
              >
                <UInput
                  v-model="resendEmail"
                  type="email"
                  autocomplete="email"
                  placeholder="you@example.com"
                  class="w-full"
                  :disabled="resendLoading"
                  @keyup.enter="resendInvite"
                />
              </UFormField>
              <UButton
                size="lg"
                class="w-full justify-center"
                :loading="resendLoading"
                :disabled="!resendEmail"
                @click="resendInvite"
              >
                Send me a new invitation link
              </UButton>
            </template>
            <p
              v-else
              class="text-gray-600 dark:text-gray-400 text-center"
            >
              If there's a pending invitation for {{ resendEmail }}, a new link is on its way. Check your inbox — the new link is valid for a limited time, so open it soon.
            </p>
            <p class="text-sm text-gray-500 dark:text-gray-400 text-center">
              Already set up your account? Sign in instead.
            </p>
          </template>

          <template v-else-if="confirmationType === 'recovery'">
            <p class="text-gray-600 dark:text-gray-400 text-center">
              This password reset link has expired or has already been used. Request a new one below.
            </p>
            <UButton
              size="lg"
              class="w-full justify-center"
              @click="goToForgotPassword"
            >
              Request a new reset link
            </UButton>
          </template>

          <p
            v-else
            class="text-gray-600 dark:text-gray-400 text-center"
          >
            This link has expired or has already been used.
          </p>

          <UButton
            variant="outline"
            size="lg"
            class="w-full justify-center"
            @click="goToSignin"
          >
            Go to Sign In
          </UButton>
        </div>

        <!-- Error State -->
        <div
          v-else-if="status === 'error'"
          class="text-center space-y-4"
        >
          <UIcon
            name="i-lucide-alert-circle"
            class="w-8 h-8 mx-auto text-red-500"
          />
          <div>
            <p class="text-lg font-medium text-gray-900 dark:text-gray-100">
              {{ getErrorTitle() }}
            </p>
            <p class="text-gray-600 dark:text-gray-400 mt-2">
              {{ errorMessage }}
            </p>
          </div>
          <div class="space-y-2">
            <UButton
              variant="outline"
              size="lg"
              class="w-full"
              @click="goToSignin"
            >
              Go to Sign In
            </UButton>
          </div>
        </div>
      </div>
    </UCard>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { $fetch } from 'ofetch'
import { useSupabaseClient, useSupabaseSession } from '../../composables/useSupabaseComposables'
import { useTeamAuthConfig } from '../../composables/useTeamAuthConfig'
import PasswordSetupForm from '../../components/PasswordSetupForm.vue'
import ResetPasswordForm from '../../components/ResetPasswordForm.vue'
import { useRoute, useRouter, definePageMeta, defineOptions } from '#imports'

const route = useRoute()
const router = useRouter()
const supabase = useSupabaseClient()
const session = useSupabaseSession()
const { loginPage, redirectTo } = useTeamAuthConfig()

// State management
const status = ref<'processing' | 'password-setup' | 'success' | 'error' | 'expired'>('processing')
const confirmationType = ref<'invite' | 'recovery' | 'email' | null>(null)
const errorMessage = ref('')
const teamName = ref('')
const teamId = ref('')
const userEmail = ref('')
const inviteRole = ref('member')
const currentSessionRef = ref(null as any)
const sessionTokens = ref<{ access_token: string, refresh_token: string } | undefined>()
const signInRequired = ref(false)
const resendEmail = ref('')
const resendLoading = ref(false)
const resendSent = ref(false)
const resendError = ref('')

// Process the confirmation on mount
onMounted(async () => {
  try {
    // Check if session already exists
    await supabase.auth.getSession()

    // Get URL parameters for non-hash confirmations
    const { token_hash, type } = route.query

    // Supabase reports /verify failures (expired, already used, ...) as error params in the URL
    // hash for the implicit flow, or in the query for PKCE. Check both before anything else.
    const hashParams = new URLSearchParams(window.location.hash.substring(1))
    const error = (route.query.error as string) || hashParams.get('error')
    const errorCode = (route.query.error_code as string) || hashParams.get('error_code')
    const errorDescription = (route.query.error_description as string) || hashParams.get('error_description')

    if (error || errorCode) {
      // type/team_id come from our own redirect_to, so they survive the error redirect
      if (type === 'invite' || type === 'recovery') confirmationType.value = type
      teamId.value = (route.query.team_id as string) || ''
      window.history.replaceState(null, '', window.location.pathname + window.location.search)

      if (errorCode === 'otp_expired' || /expired/i.test(errorDescription || '')) {
        status.value = 'expired'
        return
      }
      throw new Error(errorDescription || error || 'Confirmation failed')
    }

    // Handle hash-based invitations with streamlined approach
    if (window.location.hash && window.location.hash.includes('access_token')) {
      // Step 1: Parse tokens from URL hash
      const hashParams = new URLSearchParams(window.location.hash.substring(1))
      const accessToken = hashParams.get('access_token')
      const refreshToken = hashParams.get('refresh_token')
      const confirmType = hashParams.get('type')

      if (!accessToken || !refreshToken) {
        throw new Error('Missing access_token or refresh_token in invitation link')
      }

      // Recovery links: keep the tokens in memory only. No cookie and no client session
      // until the new password is saved, so leaving this page doesn't leave the user signed in.
      if (confirmType === 'recovery') {
        window.history.replaceState(null, '', window.location.pathname + window.location.search)
        sessionTokens.value = { access_token: accessToken, refresh_token: refreshToken }
        confirmationType.value = 'recovery'
        status.value = 'password-setup'
        return
      }

      try {
        // Step 2: Store tokens for components (no client setSession needed)
        sessionTokens.value = {
          access_token: accessToken,
          refresh_token: refreshToken,
        }

        // Step 3: Call sync-session API to set server-side cookies
        await $fetch('/api/auth/sync-session', {
          method: 'POST',
          body: {
            accessToken: accessToken,
            refreshToken: refreshToken,
          },
        })

        // Step 3.5: Refresh client session to pick up server-side cookies
        await supabase.auth.getSession()

        // Wait a moment for the session to propagate
        await new Promise(resolve => setTimeout(resolve, 100))

        // Step 4: Extract user info from JWT token for invitation processing
        let userInfo
        try {
          const tokenParts = accessToken.split('.')
          if (!tokenParts[1]) {
            throw new Error('Invalid token structure')
          }
          const tokenPayload = JSON.parse(atob(tokenParts[1]))
          userInfo = {
            id: tokenPayload.sub,
            email: tokenPayload.email,
            user_metadata: tokenPayload.user_metadata || {},
            created_at: tokenPayload.iat ? new Date(tokenPayload.iat * 1000).toISOString() : new Date().toISOString(),
            email_confirmed_at: tokenPayload.iat ? new Date(tokenPayload.iat * 1000).toISOString() : new Date().toISOString(),
          }
        }
        catch {
          throw new Error('Invalid invitation token format')
        }

        // Step 5: Process invitation metadata from JWT
        const metadata = userInfo.user_metadata
        teamId.value = metadata?.team_id || ''
        teamName.value = metadata?.team_name || ''
        inviteRole.value = metadata?.role || 'member'
        userEmail.value = userInfo.email || ''

        if (!teamId.value) {
          throw new Error('Invalid invitation: missing team information')
        }

        // Step 6: Create session object for components (no setSession call)
        const sessionForComponents = {
          access_token: accessToken,
          refresh_token: refreshToken,
          user: userInfo,
        }
        currentSessionRef.value = sessionForComponents

        // Step 7: Clear the hash from URL for security
        window.history.replaceState(null, '', window.location.pathname + window.location.search)

        // Step 8: Determine if password setup is needed
        const userCreatedAt = new Date(userInfo.created_at)
        const userConfirmedAt = new Date(userInfo.email_confirmed_at || userInfo.created_at)
        const timeDifference = Math.abs(userConfirmedAt.getTime() - userCreatedAt.getTime())

        // Step 9: Show appropriate UI based on invitation type
        if (confirmType === 'invite' || !confirmType) {
          if (timeDifference < 5 * 60 * 1000) {
            // New user - needs password setup
            confirmationType.value = 'invite'
            status.value = 'password-setup'
          }
          else {
            // Existing user - just add to team
            await handlePasswordSetupSuccess()
          }
        }
        else {
          throw new Error('Unknown confirmation type: ' + confirmType)
        }

        return // Success - exit early
      }
      catch (e: any) {
        console.error('Invitation processing failed:', e)

        // Set error state
        errorMessage.value = 'Failed to process invitation: ' + e.message
        status.value = 'error'
        return
      }
    }

    // Handle PKCE code confirmations (modern format)
    const { code } = route.query
    if (code) {
      // Wait for @nuxtjs/supabase to automatically process the PKCE code
      let attempts = 0
      const maxAttempts = 20
      const delayMs = 250

      while (!session.value && attempts < maxAttempts) {
        await new Promise(resolve => setTimeout(resolve, delayMs))
        attempts++
      }

      if (!session.value) {
        throw new Error('Failed to establish session from password reset code')
      }

      // This is a password reset confirmation. @nuxtjs/supabase stored the recovery session when
      // it exchanged the code: keep the tokens in memory and drop the stored copy before showing
      // the form, so leaving this page doesn't leave the user signed in.
      const { data: { session: recoverySession } } = await supabase.auth.getSession()
      if (!recoverySession) {
        throw new Error('Failed to establish session from password reset code')
      }
      sessionTokens.value = {
        access_token: recoverySession.access_token,
        refresh_token: recoverySession.refresh_token,
      }
      await removeStoredSession()
      window.history.replaceState(null, '', window.location.pathname)
      confirmationType.value = 'recovery'
      status.value = 'password-setup'
      return
    }

    // Handle token_hash confirmations (legacy format)
    if (token_hash) {
      if (type === 'recovery') {
        await handlePasswordReset()
      }
      else if (type === 'invite' || type === 'signup') {
        await handleInviteConfirmation()
      }
      else {
        throw new Error('Unknown confirmation type')
      }
    }
    else {
      throw new Error('Invalid confirmation link')
    }
  }
  catch (error: any) {
    console.error('Confirmation error:', error)
    status.value = 'error'
    errorMessage.value = error.message || 'An unexpected error occurred'
  }
})

// Handle invitation confirmation (simplified - most logic moved to server)
const handleInviteConfirmation = async () => {
  try {
    confirmationType.value = 'invite'

    // Session and team info are already established by server processing
    if (!session.value) {
      throw new Error('No session available after invitation processing')
    }

    const currentSession = session.value as { user: { created_at: string, email_confirmed_at?: string } }
    currentSessionRef.value = currentSession

    // All team info should already be set by server processing
    if (!teamId.value) {
      throw new Error('Invalid invitation: missing team information')
    }

    // Check if user has a strong password set (not auto-generated)
    // We'll require password setup for security
    const userCreatedAt = new Date(currentSession.user.created_at)
    const userConfirmedAt = new Date(currentSession.user.email_confirmed_at || currentSession.user.created_at)
    const timeDifference = Math.abs(userConfirmedAt.getTime() - userCreatedAt.getTime())

    // If user was just created via invitation (less than 5 minutes between creation and confirmation)
    // require password setup
    if (timeDifference < 5 * 60 * 1000) {
      status.value = 'password-setup'
    }
    else {
      // Existing user confirming invitation - just add to team
      await handlePasswordSetupSuccess()
    }
  }
  catch (error: any) {
    console.error('Invitation confirmation error:', error)
    status.value = 'error'
    errorMessage.value = error.message || 'Failed to process invitation'
  }
}

// Handle password reset
const handlePasswordReset = async () => {
  try {
    confirmationType.value = 'recovery'

    // Wait for session to be established by @nuxtjs/supabase
    let attempts = 0
    const maxAttempts = 10
    const delayMs = 250

    while (!session.value && attempts < maxAttempts) {
      await new Promise(resolve => setTimeout(resolve, delayMs))
      attempts++
    }

    if (!session.value) {
      throw new Error('Invalid or expired password reset link')
    }

    // Show password reset form
    status.value = 'password-setup'
  }
  catch (error: any) {
    console.error('Password reset error:', error)
    status.value = 'error'
    errorMessage.value = error.message || 'Failed to process password reset'
  }
}

// Handle successful password setup for invitations
const handlePasswordSetupSuccess = async () => {
  try {
    // Use the stored session data instead of session.value
    const activeSession = currentSessionRef.value

    if (!activeSession) {
      throw new Error('No valid session found for team join')
    }

    // Call the accept-invite API to add user to team
    const response = await $fetch('/api/accept-invite', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${activeSession.access_token}`,
      },
      body: {
        team_id: teamId.value,
      },
    })

    if (response.success) {
      status.value = 'success'
    }
    else {
      throw new Error(response.error || 'Failed to join team')
    }
  }
  catch (error: any) {
    console.error('Team join error:', error)
    status.value = 'error'
    errorMessage.value = error.message || 'Failed to join team'
  }
}

// Handle password setup errors
const handlePasswordSetupError = (error: string) => {
  status.value = 'error'
  errorMessage.value = error
}

// Remove this browser's stored session without revoking it on the server.
// signOut({ scope: 'local' }) also calls /logout, which ends the session the reset form still needs.
// auth-js has no public method for this; _removeSession() is what signOut uses after /logout.
const removeStoredSession = async () => {
  const auth = supabase.auth as unknown as { _removeSession?: () => Promise<void> }
  if (typeof auth._removeSession !== 'function') {
    console.error('[Team Auth] Cannot remove the stored recovery session: auth-js has no _removeSession()')
    return
  }
  await auth._removeSession()
}

// Handle successful password reset. After a recovery link the form signs in fresh with the new
// password; go to the app, or ask the user to sign in when that sign-in failed.
const handlePasswordResetSuccess = (result?: { signedIn: boolean }) => {
  status.value = 'success'
  if (!sessionTokens.value || !result) return
  if (result.signedIn) {
    window.location.href = redirectTo.value
  }
  else {
    signInRequired.value = true
  }
}

// Handle password reset errors
const handlePasswordResetError = (error: string) => {
  status.value = 'error'
  errorMessage.value = error
}

// UI helper methods
const getTitle = () => {
  switch (status.value) {
    case 'processing':
      return 'Processing Confirmation'
    case 'password-setup':
      return confirmationType.value === 'invite' ? 'Set Up Your Account' : 'Reset Your Password'
    case 'success':
      return confirmationType.value === 'invite' ? 'Welcome!' : 'Password Reset Complete'
    case 'error':
      return 'Confirmation Failed'
    case 'expired':
      return confirmationType.value === 'invite' ? 'Invitation Link Expired' : 'Link Expired'
    default:
      return 'Confirmation'
  }
}

const getSubtitle = () => {
  if (status.value === 'password-setup' && confirmationType.value === 'invite') {
    return 'Please set a password to complete your account setup'
  }
  if (status.value === 'password-setup' && confirmationType.value === 'recovery') {
    return 'Enter your new password below'
  }
  return null
}

const getSuccessMessage = () => {
  if (confirmationType.value === 'invite') {
    return 'Your account has been set up successfully!'
  }
  else if (confirmationType.value === 'recovery') {
    return 'Your password has been reset successfully!'
  }
  return 'Confirmation successful!'
}

const getErrorTitle = () => {
  if (confirmationType.value === 'invite') {
    return 'Invitation Error'
  }
  else if (confirmationType.value === 'recovery') {
    return 'Password Reset Error'
  }
  return 'Confirmation Error'
}

// Navigation methods
const goToDashboard = () => {
  // Use full page navigation to ensure server-side cookies are properly read
  window.location.href = '/dashboard'
}

const goToSignin = () => {
  router.push(loginPage.value)
}

const goToForgotPassword = () => {
  router.push('/auth/forgot-password')
}

const resendInvite = async () => {
  resendError.value = ''
  const email = resendEmail.value.trim()
  if (!email.includes('@')) {
    resendError.value = 'Please enter a valid email address'
    return
  }
  resendLoading.value = true
  try {
    await $fetch('/api/auth/resend-invite', {
      method: 'POST',
      body: { email, team_id: teamId.value },
    })
    resendSent.value = true
  }
  catch (error: any) {
    console.error('Resend invite failed:', error)
    resendError.value = 'Something went wrong. Please try again, or ask your team admin to resend the invitation.'
  }
  finally {
    resendLoading.value = false
  }
}

// Set page meta
definePageMeta({
  layout: false, // Use no layout for this page
  auth: false, // Don't require auth since this IS the auth confirmation
})

// Define component name for ESLint
defineOptions({
  name: 'AuthConfirm',
})
</script>
