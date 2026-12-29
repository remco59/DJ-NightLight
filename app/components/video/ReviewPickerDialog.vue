<script setup lang="ts">
import { reviewStars } from '~~/shared/reviews'

export type TemplateReview = { id: string, rating: number, comment: string, author: string }

const emit = defineEmits<{ pick: [review: TemplateReview], close: [] }>()

const reviews = ref<TemplateReview[]>([])
const loading = ref(true)
const failed = ref(false)
const dialog = ref<HTMLElement | null>(null)

onMounted(async () => {
  dialog.value?.focus()
  try {
    reviews.value = (await $fetch<{ reviews: TemplateReview[] }>('/api/admin/video-projects/reviews')).reviews
  } catch {
    failed.value = true
  } finally {
    loading.value = false
  }
})
</script>

<template>
  <div class="backdrop" @mousedown.self="emit('close')" @keydown.esc="emit('close')">
    <div ref="dialog" class="dialog" role="dialog" aria-modal="true" aria-label="Review kiezen" tabindex="-1">
      <header>
        <h3>Kies een review</h3>
        <button type="button" class="close" aria-label="Sluiten" @click="emit('close')"><Icon name="lucide:x" aria-hidden="true" /></button>
      </header>
      <p class="note">Alleen reviews van klanten die toestemming gaven om ze te tonen, met hun voornaam.</p>
      <div class="results">
        <p v-if="loading" class="note">Laden…</p>
        <p v-else-if="failed" class="note">Reviews laden is niet gelukt.</p>
        <p v-else-if="!reviews.length" class="note">Nog geen reviews met toestemming.</p>
        <button v-for="review in reviews" :key="review.id" type="button" class="review" @click="emit('pick', review)">
          <span class="stars" :aria-label="`${review.rating} van 5 sterren`">{{ reviewStars(review.rating) }}</span>
          <span class="comment">{{ review.comment }}</span>
          <small>{{ review.author }}</small>
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.backdrop {
  position: fixed;
  inset: 0;
  z-index: 100;
  display: grid;
  place-items: center;
  padding: 1rem;
  background: rgb(0 0 0 / .6);
}

.dialog {
  display: flex;
  flex-direction: column;
  gap: .6rem;
  width: min(30rem, 100%);
  max-height: min(34rem, 90vh);
  padding: 1rem;
  border: 1px solid var(--ve-border);
  border-radius: 14px;
  outline: 0;
  background: var(--ve-panel);
  color: var(--ve-text);
  box-shadow: 0 20px 60px rgb(0 0 0 / .5);
}

header {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

h3 { margin: 0; font-size: 1rem; }
.note { margin: 0; color: var(--ve-muted); font-size: .75rem; }

.results {
  display: flex;
  flex-direction: column;
  gap: .4rem;
  min-height: 0;
  overflow-y: auto;
}

.review {
  display: flex;
  flex-direction: column;
  flex-shrink: 0;
  gap: .25rem;
  padding: .65rem;
  border: 1px solid var(--ve-border);
  border-radius: 10px;
  background: var(--ve-bg);
  color: inherit;
  text-align: left;
  cursor: pointer;
}

.review:hover, .review:focus-visible { border-color: var(--ve-accent); }
.stars { color: #fbbf24; font-size: .8rem; }
.comment { font-size: .82rem; line-height: 1.4; }
.review small { color: var(--ve-muted); }

.close {
  display: inline-flex;
  padding: .5rem;
  border: 1px solid var(--ve-border);
  border-radius: 6px;
  background: none;
  color: inherit;
  cursor: pointer;
}
</style>
