<script setup>
import { ref } from 'vue'
import capitalCover from '../../../assets/games/cr/cr-bg.jpg'
import capitalTile from '../../../assets/games/cr/cr-tile-gold.jpg'
import courtCover from '../../../assets/games/badminton-court.webp'
import kaiCover from '../../../assets/games/badminton-kai.webp'
import { useRouter } from 'vue-router'
import { createCrRoom, joinCrRoom } from '../../../api'
import { persistCrSession } from '../../../composables/useCapitalRivals'
import { useAuth } from '../../../composables/useAuth'
import { useLocale } from '../../../composables/useLocale'

const router = useRouter()
const { user } = useAuth()
const { t, locale } = useLocale()

const name = ref(user.value?.name || '')
const code = ref('')
const busy = ref(false)
const error = ref('')
const showCapital = ref(false)

function fail(e) {
  error.value = e?.api?.message || e?.message || t('games.cr.error')
}

async function createRoom() {
  busy.value = true
  error.value = ''
  try {
    const data = persistCrSession(await createCrRoom(name.value.trim() || undefined))
    await router.push({ name: 'cr-room', params: { code: data.room.code } })
  } catch (e) {
    fail(e)
  } finally {
    busy.value = false
  }
}

async function joinRoom() {
  const roomCode = code.value.trim().toUpperCase()
  if (!roomCode) {
    error.value = t('games.cr.needCode')
    return
  }
  busy.value = true
  error.value = ''
  try {
    const data = persistCrSession(
      await joinCrRoom(roomCode, {
        name: name.value.trim() || undefined,
        playerToken: undefined,
      }),
    )
    await router.push({ name: 'cr-room', params: { code: data.room.code } })
  } catch (e) {
    fail(e)
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <section v-if="!showCapital" class="games-catalog">
    <header class="catalog-heading">
      <p class="eyebrow">JB GAMES</p>
      <h1>{{ locale === 'en' ? 'Explore games' : 'Khám phá trò chơi' }}</h1>
      <p>{{ locale === 'en' ? 'Choose a game and start playing.' : 'Chọn trò chơi yêu thích và bắt đầu.' }}</p>
    </header>
    <div class="game-grid">
      <a class="game-card" href="/badminton/">
        <div class="card-art badminton-art" :style="{ backgroundImage: 'url(' + courtCover + ')' }">
          <img class="kai-cover" :src="kaiCover" alt="" />
          <span class="card-tag">{{ locale === 'en' ? 'SPORTS · 3D' : 'THỂ THAO · 3D' }}</span>
          <div class="card-title">Jerry<br />Badminton</div>
        </div>
        <div class="card-body">
          <div><h2>Jerry Badminton</h2><p>{{ locale === 'en' ? 'Step onto the court and play badminton.' : 'Ra sân, luyện tập và thi đấu cầu lông.' }}</p></div>
          <span class="card-arrow" aria-hidden="true">→</span>
        </div>
      </a>
      <button type="button" class="game-card" @click="showCapital = true">
        <div class="card-art capital-art" :style="{ backgroundImage: 'url(' + capitalCover + ')' }">
          <img class="capital-tile" :src="capitalTile" alt="" />
          <span class="card-tag">{{ locale === 'en' ? 'STRATEGY · 2–4 PLAYERS' : 'CHIẾN THUẬT · 2–4 NGƯỜI' }}</span>
          <div class="card-title">Capital<br />Rivals</div>
        </div>
        <div class="card-body">
          <div><h2>Capital Rivals</h2><p>{{ locale === 'en' ? 'Create a room and compete with friends.' : 'Tạo phòng, tung xúc xắc và xây dựng tài sản.' }}</p></div>
          <span class="card-arrow" aria-hidden="true">→</span>
        </div>
      </button>
    </div>
  </section>
  <section v-else class="cr-lobby">
    <button type="button" class="catalog-back" :disabled="busy" @click="showCapital = false">{{ locale === 'en' ? '← All games' : '← Tất cả trò chơi' }}</button>
    <p class="eyebrow">{{ t('games.cr.eyebrow') }}</p>
    <h1>{{ t('games.cr.title') }}</h1>
    <p class="lede">{{ t('games.cr.lede') }}</p>

    <label class="field">
      <span>{{ t('games.cr.displayName') }}</span>
      <input v-model="name" maxlength="32" :placeholder="t('games.cr.namePlaceholder')" />
    </label>

    <p class="lede">{{ t('games.cr.virtualRules') }}</p>
    <div class="actions">
      <button type="button" class="btn-primary" :disabled="busy" @click="createRoom">
        {{ t('games.cr.create') }}
      </button>
      <div class="join">
        <input
          v-model="code"
          maxlength="8"
          class="code"
          :placeholder="t('games.cr.codePlaceholder')"
          @keyup.enter="joinRoom"
        />
        <button type="button" class="btn-secondary" :disabled="busy" @click="joinRoom">
          {{ t('games.cr.join') }}
        </button>
      </div>
    </div>
    <p v-if="error" class="err">{{ error }}</p>

  </section>
</template>

<style scoped>
.games-catalog {
  max-width: 88rem;
  margin: 0 auto;
  padding: clamp(2rem, 5vw, 4.5rem) clamp(1rem, 4vw, 2.5rem) 5rem;
}
.catalog-heading { margin-bottom: 2rem; }
.catalog-heading h1 { font-size: clamp(1.8rem, 4vw, 3rem); font-weight: 750; letter-spacing: -.035em; }
.catalog-heading > p:last-child { color: var(--text-2); }
.game-grid { display:grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 18rem), 26rem)); gap: 1.25rem; }
.game-card { display: block; width: 100%; text-align: left; overflow: hidden; border: 1px solid var(--line); border-radius: 1.1rem; background: var(--surface); color: var(--text); text-decoration: none; cursor: pointer; transition: transform .2s ease, border-color .2s ease, box-shadow .2s ease; }
.game-card:hover { transform: translateY(-4px); border-color: var(--text-3); box-shadow: 0 12px 28px #0002; }
.game-card:focus-visible, .catalog-back:focus-visible { outline: 3px solid #38bdf8; outline-offset: 4px; }
.card-art { position: relative; aspect-ratio: 16/10; overflow: hidden; background-size: cover; background-position:center; isolation:isolate; }
.card-art::before { position:absolute; inset:0; content:''; background:linear-gradient(90deg,#06152bef 0%,#06152b80 55%,#06152b05 100%); z-index:1; }
.capital-art::before { background:linear-gradient(90deg,#100b09ec,#100b0955 75%); }
.card-tag { position:absolute; z-index:3; top:1.05rem; left:1.1rem; padding:.35rem .55rem; border:1px solid #ffffff55; border-radius:5px; font-size:.64rem; font-weight:700; letter-spacing:.07em; color:white; background:#11182788; }
.card-title { position:absolute; z-index:3; bottom:1.1rem; left:1.1rem; line-height:.94; font-size:clamp(1.75rem, 4vw, 2.75rem); font-weight:900; letter-spacing:-.035em; color:white; text-shadow:0 3px 15px #0008; }
.kai-cover { position:absolute; height:136%; width:auto; right:1%; top:4%; z-index:2; filter:drop-shadow(0 8px 12px #0008); }
.capital-tile { position:absolute; z-index:2; width:42%; height:auto; aspect-ratio:1; object-fit:cover; top:21%; right:7%; border-radius:12%; border:2px solid #cfa96e; transform:rotate(-9deg); box-shadow:0 14px 28px #0008; }
.card-body { display:flex; justify-content:space-between; align-items:center; gap:1rem; padding:1.15rem; }
.card-body h2 { font-size:1.15rem; font-weight:700; margin:0 0 .3rem; }
.card-body p { font-size:.86rem; color:var(--text-2); margin:0; }
.card-arrow { display:grid; flex-shrink:0; place-items:center; width:2.4rem; height:2.4rem; border:1px solid var(--line); border-radius:50%; font-size:1.25rem; }
.catalog-back { display: block; color:var(--text-2); margin-bottom:1.3rem; font-size:.9rem; cursor:pointer; }
@media(prefers-reduced-motion:reduce){ .game-card{transition:none}.game-card:hover{transform:none} }
.cr-lobby {
  max-width: 40rem;
  margin: 0 auto;
  padding: 2rem 1rem 4rem;
}
.eyebrow {
  letter-spacing: 0.12em;
  text-transform: uppercase;
  font-size: 0.75rem;
  color: var(--text-3);
}
h1 {
  font-size: 2rem;
  margin: 0.35rem 0 0.5rem;
}
.lede {
  color: var(--text-2);
  margin-bottom: 1.5rem;
}
.field,
.join {
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
}
.field span {
  font-size: 0.85rem;
  color: var(--text-3);
}
input {
  border: 1px solid var(--line);
  background: var(--surface);
  color: var(--text);
  border-radius: var(--r-md);
  padding: 0.7rem 0.85rem;
}
.actions {
  display: flex;
  flex-direction: column;
  gap: 1rem;
  margin-top: 1.25rem;
}
.join {
  flex-direction: row;
  align-items: stretch;
}
.code {
  flex: 1;
  text-transform: uppercase;
}
.btn-primary,
.btn-secondary {
  border-radius: var(--r-md);
  padding: 0.75rem 1rem;
  font-weight: 600;
}
.btn-primary {
  background: var(--text);
  color: var(--bg);
}
.btn-secondary {
  border: 1px solid var(--line);
}
.game-link {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  margin-top: 2rem;
  padding: 1rem 1.15rem;
  border: 1px solid var(--line);
  border-radius: var(--r-md);
  background: var(--surface);
  color: var(--text);
}
.game-link .hint {
  font-size: 0.85rem;
  color: var(--text-2);
}
.err {
  color: #c2410c;
  margin-top: 1rem;
}
</style>
