<template>
  <div class="min-h-screen bg-gray-100">
    <a
      v-if="isAuthenticated"
      href="#admin-main"
      class="absolute left-4 top-4 z-50 -translate-y-24 rounded-md bg-white px-4 py-2 text-sm font-medium text-gray-900 shadow-md transition-transform focus:translate-y-0"
    >
      Hopp til innhold
    </a>
    <nav v-if="isAuthenticated" class="bg-white shadow-sm" aria-label="Adminmeny">
      <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div class="flex justify-between h-16">
          <div class="flex">
            <div class="shrink-0 flex items-center">
              <!-- Not a heading: every admin page owns its own <h1>. -->
              <p class="text-lg sm:text-xl font-bold text-gray-900">Admin Kontrollpanel</p>
            </div>
            <div class="hidden lg:ml-6 lg:flex lg:space-x-8">
              <router-link
                v-for="link in links"
                :key="link.name"
                :to="{ name: link.name }"
                class="inline-flex items-center px-1 pt-1 border-b-2 text-sm font-medium"
                :class="
                  $route.name === link.name
                    ? 'border-primary-500 text-gray-900'
                    : 'border-transparent text-gray-500 hover:border-gray-300 hover:text-gray-700'
                "
                :aria-current="$route.name === link.name ? 'page' : undefined"
              >
                {{ link.label }}
              </router-link>
            </div>
          </div>
          <div class="flex items-center">
            <BaseButton
              @click="handleLogout"
              variant="secondary"
              className="ml-3"
            >
              Logg ut
            </BaseButton>
          </div>
        </div>
      </div>
      <!-- Below lg the tabs above do not fit next to the title; show them as a scrollable row. -->
      <div class="lg:hidden border-t border-gray-200 px-2 py-2 flex gap-1 overflow-x-auto" data-test="mobile-nav">
        <router-link
          v-for="link in links"
          :key="link.name"
          :to="{ name: link.name }"
          class="shrink-0 rounded-md px-3 py-2 text-sm font-medium"
          :class="
            $route.name === link.name
              ? 'bg-primary-50 text-primary-700'
              : 'text-gray-600 hover:bg-gray-50 hover:text-gray-900'
          "
          :aria-current="$route.name === link.name ? 'page' : undefined"
        >
          {{ link.label }}
        </router-link>
      </div>
    </nav>

    <main id="admin-main" tabindex="-1" class="focus:outline-hidden">
      <router-view v-slot="{ Component }">
        <transition name="fade" mode="out-in">
          <component :is="Component" />
        </transition>
      </router-view>
    </main>
  </div>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { useRouter } from "vue-router";
import { useAuthStore } from "@/features/admin/stores/auth";
import { storeToRefs } from "pinia";
import BaseButton from "@/components/base/BaseButton.vue";

const router = useRouter();
const authStore = useAuthStore();
const { isAuthenticated, isAdmin } = storeToRefs(authStore);

const links = computed(() => [
  { name: "admin-dashboard", label: "Kontrollpanel" },
  { name: "admin-bookings", label: "Bestillinger" },
  { name: "admin-orders", label: "Ordre" },
  ...(isAdmin.value
    ? [
        { name: "admin-employees", label: "Ansatte" },
        { name: "admin-settings", label: "Innstillinger" },
      ]
    : []),
  { name: "admin-password", label: "Passord" },
  { name: "admin-mfa", label: "Totrinn" },
]);

const handleLogout = () => {
  authStore.logout();
  void router.push({ name: "admin-login" });
};
</script>

<style>
.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.2s ease;
}

.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}
</style>
