<script setup lang="ts">
import { mileageAmountCents, parseEuroToCents } from '~~/shared/finance'
import { apiErrorMessage } from '~/utils/api-error'

/** Works out the trips by car for every booked gig without kilometres, lets you check and change them, then registers the ticked ones. */
const props = defineProps<{ kmRateCents: number }>()
const emit = defineEmits<{ saved: [] }>()

type Proposal = { gigId: string, title: string, spentOn: string, past: boolean, to: string, found: string, description: string, oneWayKm: number | null, kilometers: number | null, error: string | null }
type Row = Proposal & { checked: boolean, km: string }

const dialog = ref<HTMLDialogElement | null>(null)
const loading = ref(false)
const saving = ref(false)
const error = ref('')
const message = ref('')
const origin = ref('')
const rate = ref('')
const rows = ref<Row[]>([])

const dayFormat = new Intl.DateTimeFormat('nl-NL', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
function day(value: string) { return dayFormat.format(new Date(`${value}T12:00:00Z`)).replace('.', '') }
function money(cents: number) { return new Intl.NumberFormat('nl-NL', { style: 'currency', currency: 'EUR' }).format(cents / 100) }
function kmOf(row: Row) { const value = Number(row.km.replace(',', '.')); return Number.isFinite(value) && value > 0 ? value : null }

const rateCents = computed(() => parseEuroToCents(rate.value))
const chosen = computed(() => rows.value.filter(row => row.checked && kmOf(row) !== null))
const totalKm = computed(() => Math.round(chosen.value.reduce((sum, row) => sum + kmOf(row)!, 0) * 10) / 10)
const totalCents = computed(() => rateCents.value === null ? 0 : chosen.value.reduce((sum, row) => sum + mileageAmountCents(kmOf(row)!, rateCents.value!), 0))

async function open() {
  error.value = ''
  message.value = ''
  rows.value = []
  rate.value = (props.kmRateCents / 100).toFixed(2).replace('.', ',')
  dialog.value?.showModal()
  loading.value = true
  try {
    const data = await $fetch<{ origin: string, gigs: Proposal[], error: string | null }>('/api/admin/mileage/missing')
    origin.value = data.origin
    if (data.error) error.value = data.error
    // Trips that already happened are ticked; future gigs can be ticked by hand.
    rows.value = data.gigs.map(gig => ({ ...gig, checked: gig.past && gig.kilometers !== null, km: gig.kilometers === null ? '' : String(gig.kilometers).replace('.', ',') }))
  }
  catch (failure: unknown) { error.value = apiErrorMessage(failure, 'De routes konden niet worden berekend.') }
  finally { loading.value = false }
}

function toggleAll(value: boolean) { for (const row of rows.value) row.checked = value && kmOf(row) !== null }

async function register() {
  error.value = ''
  if (rateCents.value === null || rateCents.value > 500) { error.value = 'Vul een tarief in tussen € 0,00 en € 5,00.'; return }
  if (!chosen.value.length) { error.value = 'Vink minstens één gig aan met een aantal kilometers.'; return }
  saving.value = true
  try {
    const result = await $fetch<{ created: number, skipped: number }>('/api/admin/mileage/missing', {
      method: 'POST',
      body: { kmRateCents: rateCents.value, items: chosen.value.map(row => ({ gigId: row.gigId, spentOn: row.spentOn, kilometers: kmOf(row)!, description: row.description })) },
    })
    dialog.value?.close()
    message.value = `${result.created} ${result.created === 1 ? 'rit' : 'ritten'} geregistreerd${result.skipped ? `, ${result.skipped} overgeslagen (had inmiddels al kilometers)` : ''}.`
    emit('saved')
  }
  catch (failure: unknown) { error.value = apiErrorMessage(failure, 'Registreren is niet gelukt.') }
  finally { saving.value = false }
}
</script>

<template>
  <div class="backfill">
    <button type="button" class="secondary" @click="open"><Icon name="lucide:route" aria-hidden="true" /> Kilometers berekenen voor gigs zonder rit</button>
    <p v-if="message" class="muted" role="status">{{ message }}</p>

    <dialog ref="dialog" class="backfill-dialog" aria-labelledby="backfill-title">
      <form @submit.prevent="register">
        <h2 id="backfill-title">Kilometers voor gigs zonder rit</h2>
        <p class="muted">Route met de auto, heen en terug, vanaf <strong>{{ origin || 'het bedrijfsadres' }}</strong>. Controleer de kilometers en pas ze aan waar nodig; alleen aangevinkte gigs worden geregistreerd.</p>

        <p v-if="loading" class="muted" role="status">Routes berekenen…</p>
        <p v-else-if="!rows.length && !error" class="muted">Alle geboekte gigs hebben al kilometers. Niets te doen.</p>

        <template v-if="rows.length">
          <div class="toolbar">
            <button type="button" class="link" @click="toggleAll(true)">Alles aanvinken</button>
            <button type="button" class="link" @click="toggleAll(false)">Niets aanvinken</button>
            <label class="rate">Tarief per km (€)<input v-model="rate" inputmode="decimal"></label>
          </div>
          <ul class="rows">
            <li v-for="row in rows" :key="row.gigId" :class="{ off: !row.checked }">
              <label class="check"><input v-model="row.checked" type="checkbox" :disabled="kmOf(row) === null" :aria-label="`${row.title} registreren`"></label>
              <div class="info">
                <strong>{{ row.title }}</strong>
                <small>{{ day(row.spentOn) }}<template v-if="!row.past"> · nog niet gereden</template> · {{ row.found || row.to || 'geen adres' }}</small>
                <small v-if="row.error" class="warn">{{ row.error }} Vul zelf de kilometers in.</small>
              </div>
              <label class="km">Km<input v-model="row.km" inputmode="decimal" placeholder="0" @input="row.checked = kmOf(row) !== null"></label>
            </li>
          </ul>
          <p class="summary" aria-live="polite">{{ chosen.length }} {{ chosen.length === 1 ? 'gig' : 'gigs' }} · {{ String(totalKm).replace('.', ',') }} km · {{ money(totalCents) }}</p>
        </template>

        <p v-if="error" class="error" role="alert">{{ error }}</p>
        <div class="actions">
          <button type="button" class="secondary" :disabled="saving" @click="dialog?.close()">Annuleren</button>
          <button class="primary" :disabled="saving || loading || !chosen.length">{{ saving ? 'Registreren…' : `${chosen.length} ${chosen.length === 1 ? 'rit' : 'ritten'} registreren` }}</button>
        </div>
      </form>
    </dialog>
  </div>
</template>

<style scoped>
.backfill { display: grid; gap: .5rem; margin-top: 1rem; }
.backfill > .secondary { justify-self: start; display: inline-flex; align-items: center; gap: .45rem; }
.backfill-dialog { width: min(46rem, calc(100% - 2rem)); padding: 1.4rem; border: 1px solid #37313d; border-radius: 1rem; background: #141119; color: var(--text); }
.backfill-dialog::backdrop { background: rgba(5, 4, 7, .72); }
h2 { margin: 0 0 .5rem; font-size: 1.3rem; }
.muted { margin: 0 0 .8rem; color: var(--text-muted); }
.toolbar { display: flex; flex-wrap: wrap; align-items: end; gap: .8rem; margin-bottom: .6rem; }
.link { border: 0; background: none; color: var(--text); text-decoration: underline; cursor: pointer; min-height: 2.75rem; }
.rate { margin-left: auto; display: grid; gap: .3rem; font-size: .8rem; font-weight: 650; color: #c9c3ce; }
.rate input { width: 7rem; }
.rows { display: grid; gap: .4rem; max-height: 55vh; overflow: auto; margin: 0; padding: 0; list-style: none; }
.rows li { display: grid; grid-template-columns: auto 1fr 6.5rem; align-items: center; gap: .7rem; padding: .55rem .7rem; border: 1px solid var(--border-strong); border-radius: .7rem; }
.rows li.off { opacity: .6; }
.info { display: grid; gap: .15rem; min-width: 0; }
.info strong { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.info small { color: var(--text-muted); overflow-wrap: anywhere; }
.info .warn { color: #ffd59a; }
.km { display: grid; gap: .2rem; font-size: .75rem; color: var(--text-subtle); }
.check input { width: 1.25rem; height: 1.25rem; }
input:not([type="checkbox"]) { width: 100%; min-height: 2.5rem; padding: .5rem .65rem; border: 1px solid var(--border-strong); border-radius: .6rem; background: var(--surface-input); color: var(--text); }
.summary { margin: .8rem 0 0; font-weight: 700; }
.error { margin: .8rem 0 0; color: #ffb3bf; }
.actions { display: flex; justify-content: flex-end; gap: .6rem; margin-top: 1.1rem; }
.primary, .secondary { min-height: 2.75rem; padding: .5rem 1.1rem; border: 1px solid transparent; border-radius: .7rem; font-weight: 800; cursor: pointer; }
.primary { background: var(--button-primary-bg); color: var(--button-primary-fg); box-shadow: var(--button-primary-glow); }
.secondary { border-color: var(--border-strong); background: var(--button-secondary-bg); color: var(--button-secondary-fg); }
button:disabled { opacity: .5; cursor: not-allowed; }
</style>
