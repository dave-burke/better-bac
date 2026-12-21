<script setup lang="ts">
import { useRouter } from 'vue-router'

import { navigateBack } from '../router'

const appVersion = __APP_VERSION__
const router = useRouter()

function goBack() {
  navigateBack(router, '/')
}
</script>

<template>
  <v-container class="py-4 pb-8" max-width="720">
    <v-card>
      <v-card-title tag="h2">About Better BAC</v-card-title>
      <v-card-subtitle>Version {{ appVersion }} by David Burke</v-card-subtitle>
      <v-card-text class="about-body">
        <p>
          This is a program for estimating your blood alcohol level. It should never be considered
          proof that you are able to safely operate a motor vehicle. When in doubt, always use a
          designated driver.
        </p>
        <p>
          Special thanks to Chelsea Riedy for making the app icon! The icon is licensed under the
          <a
            href="https://creativecommons.org/licenses/by-nc-sa/3.0/us/"
            target="_blank"
            rel="noopener noreferrer"
            >Creative Commons Attribution-Noncommercial-Share Alike 3.0 United States License</a
          >.
        </p>
        <p>
          This program is licensed under the
          <a
            href="https://www.gnu.org/licenses/gpl-3.0.html"
            target="_blank"
            rel="noopener noreferrer"
            >GPL version 3</a
          >, and the source code is available on
          <a
            href="https://github.com/dave-burke/better-bac"
            target="_blank"
            rel="noopener noreferrer"
            >GitHub</a
          >.
        </p>
        <p>
          That means, among other things, that you are free to look at the source code, learn from
          it, and use it in your own app. You may also change this app to create your own version of
          it. If you do make your own version, and you think it's better, I'd be interested to hear
          about it.
        </p>
        <p>
          This program will always be free of charge. I made this app for fun, not for profit. If
          you appreciate this app, then give your cab driver or designated driver a few extra bucks.
        </p>
      </v-card-text>
    </v-card>
  </v-container>

  <v-bottom-navigation
    tag="nav"
    grow
    role="navigation"
    aria-label="About actions"
    class="about-bottom-navigation"
  >
    <v-btn value="back" @click="goBack">
      <v-icon icon="mdi-arrow-left" />
      <span>Back</span>
    </v-btn>
  </v-bottom-navigation>
</template>

<style scoped>
.about-body {
  line-height: 1.6;
}

.about-body p + p {
  margin-top: 0.875rem;
}

.about-body a {
  color: rgb(var(--v-theme-primary));
  text-decoration: underline;
}

.about-bottom-navigation {
  border-top: thin solid rgba(var(--v-border-color), var(--v-border-opacity));
}
</style>
