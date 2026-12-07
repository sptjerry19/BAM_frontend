<script setup>
import { useRoute } from 'vue-router'
import BookingDetails from '../common/BookingDetails.vue'
const route = useRoute()
</script>
<template>
  <div class="max-w-4xl mx-auto space-y-4">
    <RouterLink class="btn-text" to="/my-bookings">← Lịch của tôi</RouterLink>
    <BookingDetails :id="String(route.params.id)" />
  </div>
</template>
