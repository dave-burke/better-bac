<script setup lang="ts">
import { RouterView } from 'vue-router'

import PersistenceGate from './components/PersistenceGate.vue'
</script>

<template>
  <v-app>
    <v-main>
      <PersistenceGate>
        <RouterView />
      </PersistenceGate>
    </v-main>
  </v-app>
</template>
