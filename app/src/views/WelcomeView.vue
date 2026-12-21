<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'

import { CONTINUE_DELAY_MS, WELCOME_SEEN_FLAG } from '../domain/flags'
import { useDomainStore } from '../stores/domain'
import { usePersistenceStore } from '../stores/persistence'

const COUNTDOWN_TICK_MS = 250
const MILLISECONDS_PER_SECOND = 1_000
const CONTINUE_LABEL = 'Continue'

const router = useRouter()
const domain = useDomainStore()
const persistence = usePersistenceStore()

// The action stays visible from the first paint so the layout does not shift,
// but it only becomes available after the reading delay elapses.
const continueEnabled = ref(domain.hasFlag(WELCOME_SEEN_FLAG))
const remainingSeconds = ref(Math.ceil(CONTINUE_DELAY_MS / MILLISECONDS_PER_SECOND))
let countdownTimer: ReturnType<typeof setInterval> | undefined

function clearCountdown() {
  if (countdownTimer !== undefined) {
    clearInterval(countdownTimer)
    countdownTimer = undefined
  }
}

onMounted(() => {
  if (continueEnabled.value) {
    return
  }

  const deadline = Temporal.Now.instant().epochMilliseconds + CONTINUE_DELAY_MS
  countdownTimer = setInterval(() => {
    const remainingMs = deadline - Temporal.Now.instant().epochMilliseconds
    remainingSeconds.value = Math.max(0, Math.ceil(remainingMs / MILLISECONDS_PER_SECOND))
    if (remainingMs <= 0) {
      continueEnabled.value = true
      clearCountdown()
    }
  }, COUNTDOWN_TICK_MS)
})

onBeforeUnmount(clearCountdown)

function acknowledge() {
  if (!continueEnabled.value) {
    return
  }
  domain.setFlag(WELCOME_SEEN_FLAG, true)
  void router.replace({ name: persistence.needsProfileSetup ? 'prefs' : 'home' })
}
</script>

<template>
  <v-container class="py-4 pb-8" max-width="720">
    <v-card>
      <v-card-title tag="h2" class="text-wrap">
        This is important! Please read this message now since you will only see it once!
      </v-card-title>
      <v-card-text class="welcome-body">
        <p>
          This app will <em>estimate</em> your Blood Alcohol Content (BAC). This app cannot
          determine whether you are able to safely or legally operate a motor vehicle (or do
          anything else for that matter).
        </p>
        <p>
          Better BAC is distributed in the hope that it will be useful, but
          <strong>WITHOUT ANY WARRANTY</strong>; without even the implied warranty of
          MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the
          <a
            href="https://www.gnu.org/licenses/gpl-3.0.html"
            target="_blank"
            rel="noopener noreferrer"
            >GNU General Public License</a
          >
          for more details.
        </p>
        <p>For more information, choose "About" or "Help" in the app menu.</p>
      </v-card-text>
    </v-card>

    <p
      v-if="!continueEnabled"
      class="text-body-medium text-medium-emphasis mt-4 text-center"
      aria-hidden="true"
    >
      You can continue in {{ remainingSeconds }}
      {{ remainingSeconds === 1 ? 'second' : 'seconds' }}.
    </p>
    <span role="status" class="d-sr-only">
      {{ continueEnabled ? 'You can continue now.' : '' }}
    </span>
  </v-container>

  <v-bottom-navigation
    tag="nav"
    grow
    role="navigation"
    aria-label="Welcome actions"
    class="welcome-bottom-navigation"
  >
    <v-btn
      value="continue"
      :disabled="!continueEnabled"
      :aria-label="CONTINUE_LABEL"
      @click="acknowledge"
    >
      <span>{{ CONTINUE_LABEL }}</span>
    </v-btn>
  </v-bottom-navigation>
</template>

<style scoped>
.welcome-body {
  line-height: 1.6;
}

.welcome-body p + p {
  margin-top: 0.875rem;
}

.welcome-body a {
  color: rgb(var(--v-theme-primary));
  text-decoration: underline;
}

.welcome-bottom-navigation {
  border-top: thin solid rgba(var(--v-border-color), var(--v-border-opacity));
}

.welcome-bottom-navigation :deep(.v-btn) {
  max-width: none;
}
</style>
